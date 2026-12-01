export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  const { prompt, mode, currentSettings } = req.body || {};

  if (mode !== 'Professional') {
    return res.status(403).json({ error: 'Forbidden: FrameAI is exclusively available in Professional mode.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is not configured on Vercel.' });
  }

  try {
    if (!prompt) {
      return res.status(400).json({ error: 'Missing prompt in request body.' });
    }

    const systemInstruction = `You are FrameAI, an expert photo and video editing assistant built into FrameCraft (operating in Professional mode). 
Current editing settings: ${JSON.stringify(currentSettings || { brightness: 100, contrast: 100, saturation: 100, warmth: 0, presetName: 'Normal' })}.
Provide a helpful, friendly, and concise editing recommendation. 
You must also return structured JSON suggestions for filter/adjustment values when appropriate. 
Respond in valid JSON format with the following keys:
{
  "message": "Your helpful advice and recommendation here...",
  "suggestions": {
    "brightness": number (optional, e.g. 110),
    "contrast": number (optional, e.g. 105),
    "saturation": number (optional, e.g. 115),
    "warmth": number (optional, e.g. 10),
    "presetName": "string (optional, e.g. Cinematic Warm, Professional Clean, Moody Mono)"
  }
}`;

    const geminiUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";

    const response = await fetch(geminiUrl, {
      method: 'POST',
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${systemInstruction}\n\nUser Request: ${prompt}`
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `Gemini API error: ${errText}` });
    }

    const data = await response.json();
    const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!candidateText) {
      return res.status(500).json({ error: 'Invalid or empty response received from Gemini API.' });
    }

    let parsedResult;
    try {
      parsedResult = JSON.parse(candidateText);
    } catch (parseErr) {
      parsedResult = {
        message: candidateText,
        suggestions: null
      };
    }

    return res.status(200).json(parsedResult);
  } catch (error) {
    console.error('FrameAI serverless function error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error in FrameAI function.' });
  }
}
