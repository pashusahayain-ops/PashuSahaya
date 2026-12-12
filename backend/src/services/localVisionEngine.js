/**
 * PashuSahay Local Vision Engine (offline, ONNX Runtime)
 * -------------------------------------------------------
 * Adds real pixel-level image understanding beside the local llama.cpp GGUF
 * decision engine. MobileNetV2 runs locally from AI/vision-models and never
 * calls a cloud service. sharp handles EXIF rotation and preprocessing for
 * both the vision model and Tesseract OCR.
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "../../..");
const VISION_DIR = process.env.VISION_MODEL_DIR || path.join(ROOT_DIR, "AI", "vision-models");
const MODEL_PATH = path.join(VISION_DIR, "mobilenetv2-7.onnx");
const LABELS_PATH = path.join(VISION_DIR, "imagenet_classes.txt");
const MODEL_NAME = "mobilenetv2-7-onnx-local";
const IMAGE_SIZE = 224;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

const SPECIES_VISION_RULES = [
  ["Canine / Dog", /\b(dog|dogs|puppy|puppies|hound|retriever|terrier|shepherd|husky|beagle|poodle|bulldog|boxer|collie|saluki|mastiff|schipperke|affenpinscher|basenji|blenheim|papillon|pug|chow|airedale|kelpie|whippet|greyhound|lhasa|shiba|akita|samoyed|siberian)\b/i],
  ["Feline / Cat", /\b(cat|cats|kitten|kittens|tabby|siamese|persian|angora|lynx|bobcat|tiger cat|domestic cat)\b/i],
  ["Bovine / Cattle", /\b(cow|cows|bull|bison|ox|bovine|calf|cattle)\b/i],
  ["Buffalo", /\b(buffalo|water buffalo|bison)\b/i],
  ["Caprine / Goat", /\b(goat|goats|kid|nanny goat)\b/i],
  ["Ovine / Sheep", /\b(sheep|ram|ewe|lamb)\b/i],
  ["Swine / Pig", /\b(pig|pigs|piglet|boar|swine|sow)\b/i],
  ["Equine / Horse", /\b(horse|pony|foal|colt|mare|stallion)\b/i],
  ["Avian / Poultry", /\b(chicken|hen|rooster|duck|goose|pigeon|parrot|bird|avian|turkey|peacock|owl|eagle)\b/i],
  ["Rabbit", /\b(rabbit|bunny|hare)\b/i]
];

let sessionPromise = null;
let cachedLabels = null;

function getSharp() {
  return require("sharp");
}

function getOrt() {
  return require("onnxruntime-node");
}

function readableFile(file) {
  try {
    return fs.existsSync(file) && fs.statSync(file).size > 0;
  } catch (_) {
    return false;
  }
}

function getSession() {
  if (!readableFile(MODEL_PATH)) {
    return Promise.reject(new Error("Local vision model is not installed"));
  }
  if (!sessionPromise) {
    const ort = getOrt();
    sessionPromise = ort.InferenceSession.create(MODEL_PATH, {
      executionProviders: ["cpu"],
      graphOptimizationLevel: "all"
    }).catch((err) => {
      sessionPromise = null;
      throw err;
    });
  }
  return sessionPromise;
}

function getLabels() {
  if (cachedLabels) return cachedLabels;
  if (!readableFile(LABELS_PATH)) return [];
  cachedLabels = fs.readFileSync(LABELS_PATH, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return cachedLabels;
}

function softmax(values) {
  const max = Math.max(...values);
  const exps = values.map((v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((v) => v / sum);
}

function speciesFromLabels(labels) {
  const text = labels.map((x) => x.label).join(" ");
  for (const [label, re] of SPECIES_VISION_RULES) {
    if (re.test(text)) return label;
  }
  return null;
}

async function toModelTensor(buffer) {
  const sharp = getSharp();
  const { data, info } = await sharp(buffer, { failOn: "none" })
    .rotate()
    .resize(IMAGE_SIZE, IMAGE_SIZE, { fit: "cover", position: "centre", kernel: "lanczos3" })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const channels = info.channels || 3;
  const pixels = info.width * info.height;
  const values = new Float32Array(3 * pixels);
  for (let i = 0; i < pixels; i++) {
    for (let c = 0; c < 3; c++) {
      const value = (data[i * channels + c] || 0) / 255;
      values[c * pixels + i] = (value - MEAN[c]) / STD[c];
    }
  }
  const ort = getOrt();
  return new ort.Tensor("float32", values, [1, 3, IMAGE_SIZE, IMAGE_SIZE]);
}

/**
 * Prepare an image for Tesseract: EXIF-correct, greyscale, normalise contrast,
 * upscale and sharpen. Falls back to the original buffer on any error.
 */
async function preprocessForOcr(buffer) {
  try {
    const sharp = getSharp();
    const meta = await sharp(buffer, { failOn: "none" }).metadata().catch(() => ({}));
    const width = Math.min(2400, Math.max(meta.width || 800, 1200));
    return await sharp(buffer, { failOn: "none" })
      .rotate()
      .greyscale()
      .normalise()
      .resize({ width, withoutEnlargement: false, kernel: "lanczos3" })
      .sharpen()
      .png()
      .toBuffer();
  } catch (_) {
    return buffer;
  }
}

/**
 * Run local MobileNetV2 classification. Never throws: returns available:false
 * with a reason so the file reader degrades gracefully.
 */
async function analyzeImageLocal(buffer) {
  try {
    const session = await getSession();
    const labels = getLabels();
    if (!labels.length) throw new Error("ImageNet label list is missing");

    const tensor = await toModelTensor(buffer);
    const results = await session.run({ [session.inputNames[0]]: tensor });
    const raw = results[session.outputNames[0]];
    const values = raw && raw.data ? Array.from(raw.data) : [];
    if (!values.length) throw new Error("Vision model returned no output");

    const probs = softmax(values);
    const top5 = probs
      .map((confidence, index) => ({ index, label: labels[index] || `class_${index}`, confidence }))
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 5)
      .map((x) => ({ ...x, confidence: Math.round(x.confidence * 1000) / 1000 }));

    return {
      available: true,
      model: MODEL_NAME,
      localOnly: true,
      top5,
      speciesHint: speciesFromLabels(top5),
      labelsCount: labels.length
    };
  } catch (err) {
    return { available: false, model: MODEL_NAME, localOnly: true, reason: err.message };
  }
}

function visionStatus() {
  const modelInstalled = readableFile(MODEL_PATH);
  const labelsCount = getLabels().length;
  const installed = modelInstalled && labelsCount > 0;
  return {
    localOnly: true,
    installed,
    reason: installed ? null : !modelInstalled ? "Local vision model is not installed" : "ImageNet label list is missing",
    model: MODEL_NAME,
    modelFile: path.relative(ROOT_DIR, MODEL_PATH).replace(/\\/g, "/"),
    labelsFile: path.relative(ROOT_DIR, LABELS_PATH).replace(/\\/g, "/"),
    labelsCount,
    input: `${IMAGE_SIZE}x${IMAGE_SIZE} RGB`,
    runtime: "onnxruntime-node (CPU)",
    preprocessing: "sharp (EXIF rotate / greyscale / normalise / sharpen)",
    loaded: !!sessionPromise
  };
}

module.exports = {
  analyzeImageLocal,
  preprocessForOcr,
  visionStatus
};
