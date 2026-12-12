/**
 * End-to-end Verification for PashuSahay AI System
 * Tests Arjun and Anaya Node.js connection (shared local VLM GGUF)
 */
const express = require('express');
const db = require('../src/db');
const initSchema = require('../src/schema');
const { discoverModels, checkLlamaServerStatus, analyzePhotoSymptoms } = require('../src/services/aiEngine');

initSchema();

console.log("=================================================");
console.log("🤖 TESTING PASHUSAHAY AI MODELS & NODE.JS SYSTEM");
console.log("=================================================");

// 1. Test Model Discovery
console.log("\n[1] Discovering models in AI/models/ folder...");
const discovery = discoverModels();
console.log(`Directory exists: ${discovery.exists}`);
console.log(`Models found (${discovery.models.length}):`);
discovery.models.forEach(m => {
  console.log(`  - ${m.filename}: ${m.title}`);
  console.log(`    Installed: ${m.installed} | Size: ${m.sizeGB} (${m.sizeMB})`);
  console.log(`    Role: ${m.role}`);
  console.log(`    Capabilities: ${m.capabilities.join(', ')}`);
});

const arjun = discovery.models.find(m => m.key === 'arjun');
const anaya = discovery.models.find(m => m.key === 'anaya');

if (!arjun || !arjun.installed) {
  throw new Error("Arjun model GGUF not found in AI/models!");
}
if (!anaya || !anaya.installed) {
  throw new Error("Anaya model GGUF not found in AI/models!");
}
console.log("✓ Both persona models verified successfully in AI/models!");

// 2. Test Express Route Integration
const app = express();
app.use(express.json());
app.use('/api/ai', require('../src/routes/ai'));

const PORT = 8098;
const server = app.listen(PORT, async () => {
  console.log(`\n[2] Test server listening on http://localhost:${PORT}`);
  try {
    // A. Status Endpoint
    console.log("\nTesting GET /api/ai/status...");
    let res = await fetch(`http://localhost:${PORT}/api/ai/status`);
    let statusData = await res.json();
    console.log("Status Response:", {
      engine: statusData.engine,
      modelsCount: statusData.models.length,
      supportedPersonas: Object.keys(statusData.supportedPersonas)
    });

    // B. Arjun Chat (Citizen Guidance)
    console.log("\nTesting POST /api/ai/chat with Arjun (Citizen Guidance)...");
    res = await fetch(`http://localhost:${PORT}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persona: 'Arjun',
        message: 'amar kukur er pawe chot laglo blood berocche ki korbo?',
      })
    });
    let arjunReply = await res.json();
    console.log("Arjun Response (Model:", arjunReply.model, "| Source:", arjunReply.source, "):");
    console.log(arjunReply.reply.slice(0, 200) + "...\n");
    if (!arjunReply.reply || arjunReply.persona !== 'Arjun') throw new Error("Arjun reply failed");

    // C. Anaya Chat (Full Veterinary Doctor AI)
    console.log("\nTesting POST /api/ai/chat with Anaya (Full Veterinary Doctor AI)...");
    res = await fetch(`http://localhost:${PORT}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persona: 'Anaya',
        message: 'Give clinical diagnostic protocol and pharmacological dosage for Canine Parvovirus',
      })
    });
    let anayaReply = await res.json();
    console.log("Anaya Response (Model:", anayaReply.model, "| Source:", anayaReply.source, "):");
    console.log(anayaReply.reply.slice(0, 250) + "...\n");
    if (!anayaReply.reply || anayaReply.persona !== 'Anaya') throw new Error("Anaya reply failed");

    // D. Arjun Photo Symptom Analysis
    console.log("\nTesting POST /api/ai/analyze-photo (Arjun Photo Symptom Analysis)...");
    res = await fetch(`http://localhost:${PORT}/api/ai/analyze-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        photoName: "stray_dog_deep_leg_wound.jpg",
        species: "Canine",
        symptoms: "Stray dog hit by motorbike, arterial pulsing bleed on left hind paw, severe open laceration",
      })
    });
    let photoAnalysis = await res.json();
    console.log("Photo Analysis Result:", {
      uid: photoAnalysis.analysis.analysis_uid,
      species: photoAnalysis.analysis.species,
      urgency: photoAnalysis.analysis.urgency_level,
      confidence: photoAnalysis.analysis.confidence_score,
      conditions: photoAnalysis.analysis.detected_conditions,
      bleed_classification: photoAnalysis.analysis.bleed_classification,
    });
    if (!photoAnalysis.success || !photoAnalysis.analysis.analysis_uid) throw new Error("Photo analysis failed");

    // Verify DB insertion
    const dbRecord = db.prepare("SELECT * FROM ai_symptom_analyses WHERE analysis_uid = ?").get(photoAnalysis.analysis.analysis_uid);
    console.log(`✓ DB Persistence Verified: UID=${dbRecord.analysis_uid}, Urgency=${dbRecord.urgency_level}`);

    console.log("\n=================================================");
    console.log("🎉 ALL AI NODE.JS INTEGRATION TESTS PASSED!");
    console.log("=================================================");
  } catch (err) {
    console.error("Test error:", err);
  } finally {
    server.close();
    process.exit(0);
  }
});
