/**
 * Single source of truth for the local GGUF files.
 * One llama.cpp server loads the chat model together with the multimodal
 * projector, so text and photo requests share the same warm process.
 */
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "../../..");
const MODELS_DIR = path.join(ROOT_DIR, "AI", "models");
const MODEL_ALIAS = process.env.LOCAL_CHAT_MODEL_FILE || "Arjun_Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf";
const MMPROJ_ALIAS = process.env.VLM_MMPROJ_FILE || "Anaya_mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf";

const MODEL_PATH = path.join(MODELS_DIR, MODEL_ALIAS);
const MMPROJ_PATH = path.join(MODELS_DIR, MMPROJ_ALIAS);

module.exports = {
  ROOT_DIR,
  MODELS_DIR,
  MODEL_ALIAS,
  MMPROJ_ALIAS,
  MODEL_PATH,
  MMPROJ_PATH
};
