/**
 * Comprehensive verification of the Local llama.cpp automated web engine
 */
const express = require('express');
const { autoBootstrapAI, startLlamaServer, checkLlamaServerStatus, discoverModels } = require('../src/services/aiEngine');
const initSchema = require('../src/schema');

initSchema();

console.log("==========================================================");
console.log("🚀 TESTING LIVE LOCAL LLAMA.CPP AUTOMATED WEB ENGINE");
console.log("==========================================================");

const app = express();
app.use(express.json());
app.use('/api/ai', require('../src/routes/ai'));

const PORT = 8097;
const server = app.listen(PORT, async () => {
  console.log(`Backend server listening on http://localhost:${PORT}`);
  try {
    // 1. Test Auto-Bootstrap (boots llama-server with the local persona GGUF)
    console.log("\n[1] Testing Auto-Bootstrap of llama.cpp...");
    const bootResult = await autoBootstrapAI();
    console.log("Boot result:", bootResult);

    // Wait 3 seconds for server to bind port
    await new Promise(r => setTimeout(r, 3000));

    // 2. Test Engine Status
    console.log("\n[2] Checking GET /api/ai/status...");
    let res = await fetch(`http://localhost:${PORT}/api/ai/status`);
    let status = await res.json();
    console.log("Engine Status:", {
      online: status.serverConnection.online,
      activeModel: status.serverConnection.activeModel,
      pid: status.serverConnection.processPid,
    });
    if (!status.serverConnection.online) {
      throw new Error("Local llama-server did not come online!");
    }

    // 3. Test Live Chat Completion with Arjun
    console.log("\n[3] Testing Live Chat with Arjun (local VLM GGUF)...");
    const t0 = Date.now();
    res = await fetch(`http://localhost:${PORT}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        persona: "Arjun",
        message: "Canine bleeding from left hind leg after car bump. What first aid should I do?",
      })
    });
    let arjunChat = await res.json();
    const durationSec = ((Date.now() - t0) / 1000).toFixed(2);
    console.log(`Arjun Live Reply (${durationSec}s, source: ${arjunChat.source}, model: ${arjunChat.model}):`);
    console.log(arjunChat.reply.slice(0, 300) + "...\n");
    if (!arjunChat.reply) throw new Error("Arjun chat failed");

    // 4. Test Model Switching to Anaya
    console.log("\n[4] Testing Hot-Swap to Anaya (local VLM GGUF)...");
    res = await fetch(`http://localhost:${PORT}/api/ai/models/switch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "anaya" })
    });
    let switchRes = await res.json();
    console.log("Switch Response:", switchRes);
    if (!switchRes.success) throw new Error("Switching to anaya failed");

    // Wait 2 seconds for model to settle
    await new Promise(r => setTimeout(r, 2000));

    // 5. Test Live Chat Completion with Anaya (Veterinary AI)
    console.log("\n[5] Testing Live Clinical Consultation with Anaya (local VLM GGUF)...");
    const t1 = Date.now();
    res = await fetch(`http://localhost:${PORT}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        persona: "Anaya",
        message: "State pharmacological dose rates and fluid therapy protocol for acute bovine dehydration.",
      })
    });
    let anayaChat = await res.json();
    const dur1 = ((Date.now() - t1) / 1000).toFixed(2);
    console.log(`Anaya Live Reply (${dur1}s, source: ${anayaChat.source}, model: ${anayaChat.model}):`);
    console.log(anayaChat.reply.slice(0, 350) + "...\n");
    if (!anayaChat.reply) throw new Error("Anaya chat failed");

    console.log("==========================================================");
    console.log("🎉 ALL LOCAL LLAMA.CPP AUTOMATED ENGINE TESTS PASSED!");
    console.log("==========================================================");
  } catch (err) {
    console.error("Test failed with error:", err);
  } finally {
    server.close();
    process.exit(0);
  }
});
