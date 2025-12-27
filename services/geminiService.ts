
import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import { MeetingSummary, TranscriptSegment, SpeakerInfo } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

export const processMeetingAudio = async (audioBase64: string, mimeType: string): Promise<{ transcript: TranscriptSegment[], summary: MeetingSummary }> => {
  const model = "gemini-3-flash-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          {
            inlineData: {
              data: audioBase64,
              mimeType: mimeType
            }
          },
          {
            text: `Please transcribe this meeting audio accurately, performing speaker diarization to distinguish between different participants (e.g., "Speaker 1", "Speaker 2", or names if explicitly mentioned). 
            
            Then, provide a structured summary in JSON format.
            The JSON should follow this schema:
            {
              "transcript": [
                { "speaker": "Name or Speaker ID", "text": "What they said" }
              ],
              "summary": {
                "overview": "A concise paragraph summarizing the meeting",
                "keyPoints": ["Point 1", "Point 2", ...],
                "actionItems": ["Action 1", "Action 2", ...],
                "sentiment": "The overall tone of the meeting",
                "speakers": [
                  { "name": "Speaker Name/ID", "contribution": "Summary of what this person discussed or their main role in the meeting" }
                ]
              }
            }`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          transcript: { 
            type: Type.ARRAY, 
            items: {
              type: Type.OBJECT,
              properties: {
                speaker: { type: Type.STRING },
                text: { type: Type.STRING }
              },
              required: ["speaker", "text"]
            }
          },
          summary: {
            type: Type.OBJECT,
            properties: {
              overview: { type: Type.STRING },
              keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
              sentiment: { type: Type.STRING },
              speakers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    contribution: { type: Type.STRING }
                  },
                  required: ["name", "contribution"]
                }
              }
            },
            required: ["overview", "keyPoints", "actionItems", "sentiment", "speakers"]
          }
        },
        required: ["transcript", "summary"]
      }
    }
  });

  const result = JSON.parse(response.text || "{}");
  return {
    transcript: result.transcript || [],
    summary: result.summary || {
      overview: "Could not generate overview.",
      keyPoints: [],
      actionItems: [],
      sentiment: "Neutral",
      speakers: []
    }
  };
};

export const generateSummaryFromText = async (transcript: string): Promise<MeetingSummary> => {
    const model = "gemini-3-flash-preview";
    
    const response = await ai.models.generateContent({
        model,
        contents: [{
            role: "user",
            parts: [{
                text: `Analyze the following meeting transcript and provide a structured summary including speaker information.
                Transcript: ${transcript}
                
                Respond in JSON:
                {
                  "overview": "concise overview",
                  "keyPoints": ["point1", "point2"],
                  "actionItems": ["action1", "action2"],
                  "sentiment": "tone",
                  "speakers": [{ "name": "name", "contribution": "role/summary" }]
                }`
            }]
        }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    overview: { type: Type.STRING },
                    keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                    actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
                    sentiment: { type: Type.STRING },
                    speakers: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                name: { type: Type.STRING },
                                contribution: { type: Type.STRING }
                            },
                            required: ["name", "contribution"]
                        }
                    }
                },
                required: ["overview", "keyPoints", "actionItems", "sentiment", "speakers"]
            }
        }
    });

    return JSON.parse(response.text || "{}");
};
