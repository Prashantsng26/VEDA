const http = require("http");

function request(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, body: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on("error", (e) => reject(e));

    if (postData) {
      req.write(JSON.stringify(postData));
    }
    req.end();
  });
}

async function run() {
  console.log("=== Testing VedaAI Health Endpoint ===");
  try {
    const health = await request({
      hostname: "localhost",
      port: 4000,
      path: "/api/health",
      method: "GET"
    });
    console.log("Health Check Status:", health.status);
    console.log("Health Check Body:", JSON.stringify(health.body, null, 2));

    if (health.status !== 200) {
      console.error("Health check failed!");
      process.exit(1);
    }

    console.log("\n=== Creating a Test Assignment ===");
    const testAssignment = {
      subject: "Science",
      topic: "Respiration",
      description: "CBSE Class 8 Chapter on Respiration in Organisms",
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      questionTypes: [
        { type: "MCQ", count: 3, marksEach: 5 },
        { type: "ShortAnswer", count: 2, marksEach: 5 }
      ],
      totalQuestions: 5,
      totalMarks: 25,
      difficultyDistribution: { easy: 40, medium: 40, hard: 20 },
      additionalInstructions: "Focus on aerobic and anaerobic pathways."
    };

    const createRes = await request({
      hostname: "localhost",
      port: 4000,
      path: "/api/assignments",
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      }
    }, testAssignment);

    console.log("Create Assignment Status:", createRes.status);
    console.log("Created Assignment Details:", JSON.stringify(createRes.body, null, 2));

    const assignmentId = createRes.body._id;
    if (!assignmentId) {
      console.error("Failed to get assignment ID!");
      process.exit(1);
    }

    console.log("\nWaiting for async paper generation (polling status)...");
    let status = "pending";
    let checkRes;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 1000));
      checkRes = await request({
        hostname: "localhost",
        port: 4000,
        path: `/api/assignments/${assignmentId}`,
        method: "GET"
      });
      status = checkRes.body.status;
      console.log(`Checking status (attempt ${i + 1}): ${status}`);
      if (status === "complete" || status === "error") {
        break;
      }
    }

    console.log("\n=== Checking Assignment Status ===");
    console.log("Assignment Status:", status);
    if (checkRes.body.errorMessage) {
      console.log("Error Message:", checkRes.body.errorMessage);
    }


    console.log("\n=== Fetching Generated Question Paper ===");
    const paperRes = await request({
      hostname: "localhost",
      port: 4000,
      path: `/api/papers/by-assignment/${assignmentId}`,
      method: "GET"
    });

    console.log("Fetch Paper Status:", paperRes.status);
    if (paperRes.status === 200) {
      const paper = paperRes.body;
      console.log("\n=================== GENERATED PAPER ===================");
      console.log(`Title: ${paper.title}`);
      console.log(`Subject: ${paper.subject}`);
      console.log(`Total Marks: ${paper.totalMarks}`);
      console.log(`Estimated Duration: ${paper.duration}`);
      console.log("-------------------------------------------------------");
      
      paper.sections.forEach((section) => {
        console.log(`\n${section.title}`);
        console.log(`Instructions: ${section.instruction}`);
        section.questions.forEach((q, idx) => {
          console.log(`  Q${idx + 1}. ${q.text} [Marks: ${q.marks}, Difficulty: ${q.difficulty}]`);
          if (q.options) {
            console.log(`     Options: ${q.options.join(" | ")}`);
          }
          console.log(`     Answer: ${q.answer}`);
          console.log(`     Explanation: ${q.explanation}`);
        });
      });
      console.log("=======================================================");
    } else {
      console.error("Failed to fetch generated paper:", paperRes.body);
    }

  } catch (error) {
    console.error("Test execution failed:", error);
  }
}

run();
