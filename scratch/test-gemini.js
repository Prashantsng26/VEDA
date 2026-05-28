const { GoogleGenerativeAI } = require("@google/generative-ai");
require("dotenv").config({ path: "./apps/api/.env" });

async function run() {
  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  console.log("Using API Key:", apiKey ? apiKey.substring(0, 10) + "..." : "undefined");
  console.log("Using Model:", modelName);

  if (!apiKey) {
    console.error("Error: GEMINI_API_KEY is not defined in apps/api/.env");
    return;
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: modelName });

  try {
    console.log("Sending test prompt to Gemini...");
    const result = await model.generateContent("Say hello!");
    console.log("Success! Response text:", result.response.text());
  } catch (err) {
    console.error("Gemini API Error details:");
    console.error("Status:", err.status);
    console.error("Message:", err.message);
    if (err.errorDetails) {
      console.error("Error Details:", JSON.stringify(err.errorDetails, null, 2));
    } else {
      console.error("No additional error details available.");
    }
  }
}

run();
