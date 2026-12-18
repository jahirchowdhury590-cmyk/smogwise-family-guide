import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = "Smogshieldprofiles";

function buildActionPlan(aqi, familyRisk = []) {
  const actions = [];
  if (aqi >= 200) {
    actions.push("সকালের বাইরে বের হওয়া এড়িয়ে চলুন এবং জানালা বন্ধ রাখুন।");
    actions.push("বাইরে গেলে N95/FFP2 মাস্ক পরুন।");
  } else if (aqi >= 100) {
    actions.push("দীর্ঘক্ষণ বাইরে অবস্থান কমান এবং ঘরের বাতাস পরিষ্কার রাখুন।");
  } else {
    actions.push("স্বাভাবিক সতর্কতা বজায় রাখুন এবং নিয়মিত AQI আপডেট দেখুন।");
  }

  if (familyRisk.includes("child") || familyRisk.includes("elderly") || familyRisk.includes("asthma")) {
    actions.push("শিশু, বয়স্ক বা শ্বাসকষ্ট/অ্যাজমা থাকা সদস্যদের জন্য বাড়তি ইনডোর সুরক্ষা ও ওষুধ হাতের কাছে রাখুন।");
  }
  return actions;
}

export const handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  const method = event?.requestContext?.http?.method || event?.httpMethod || "POST";
  if (method === "OPTIONS") {
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  try {
    let body = {};
    if (event?.body) {
      body = typeof event.body === "string" ? JSON.parse(event.body) : event.body;
    }

    const userId = body.userId || event?.queryStringParameters?.userId || "demo-user-1";

    if (method === "GET") {
      const res = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { userId }
      }));
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ profile: res.Item || null })
      };
    }

    const city = body.city || "Bardhaman";
    const aqi = Number(body.aqi ?? 145);
    const familyRisk = Array.isArray(body.familyRisk) ? body.familyRisk : ["elderly"];
    const checklist = body.checklist || {};
    const actionPlan = buildActionPlan(aqi, familyRisk);

    const record = {
      userId,
      city,
      aqi,
      familyRisk,
      checklist,
      actionPlan,
      updatedAt: new Date().toISOString()
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: record
    }));

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        message: "SmogShield profile & action plan saved",
        data: record
      })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message || "Internal error" })
    };
  }
};
