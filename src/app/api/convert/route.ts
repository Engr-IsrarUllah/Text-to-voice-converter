import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import mime from 'mime';
import mammoth from 'mammoth';
import PDFParser from 'pdf2json';

// Ensure this path is correct based on where you put your lib folder
import { convertToWav } from '@/lib/wavConverter'; 

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');

async function ensureDir() {
  try {
    await mkdir(UPLOAD_DIR, { recursive: true });
  } catch (e) {
    // Directory already exists
  }
}

// Helper function to parse PDF
function parsePdf(buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const parser = new PDFParser(null, 1);
    parser.on('pdfParser_dataError', (errData: any) => reject(new Error(errData.parserError)));
    parser.on('pdfParser_dataReady', () => resolve(parser.getRawTextContent()));
    parser.parseBuffer(buffer);
  });
}

export async function POST(req: NextRequest) {
  await ensureDir();

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const manualText = formData.get('text') as string | null;

    let extractedText = '';

    // LOGIC: Check for File OR Text Input
    if (file && file.size > 0) {
      // 1. Process File
      const buffer = Buffer.from(await file.arrayBuffer());
      const fileName = file.name.replace(/\s+/g, '_'); 
      const filePath = path.join(UPLOAD_DIR, fileName);
      await writeFile(filePath, buffer);

      const ext = path.extname(fileName).toLowerCase();
      if (ext === '.pdf') {
        extractedText = await parsePdf(buffer);
      } else if (ext === '.docx') {
        const result = await mammoth.extractRawText({ buffer });
        extractedText = result.value;
      } else if (ext === '.txt') {
        extractedText = buffer.toString('utf-8');
      } else {
        return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
      }
      extractedText = decodeURIComponent(extractedText);
    } 
    else if (manualText && manualText.trim().length > 0) {
      // 2. Process Direct Text
      extractedText = manualText;
    } 
    else {
      return NextResponse.json({ error: 'Please upload a file or enter text.' }, { status: 400 });
    }

    // 3. Configure Google GenAI (Multi-Speaker)
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    });

    const config = {
      temperature: 1,
      responseModalities: ['audio'] as any,
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            {
              speaker: 'Speaker 1', 
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } }
            },
            {
              speaker: 'Speaker 2', 
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } }
            },
          ]
        },
      },
    };
    
    const model = 'gemini-2.5-flash-preview-tts';

    // Instruction Prompt
    const promptText = `
    Read the following text aloud. 
    If the text has explicit labels like "Speaker 1:" or "Speaker 2:", follow them.
    If it is a general document, alternate paragraphs between Speaker 1 and Speaker 2.
    
    Here is the text content:
    ${extractedText}
    `;

    const contents = [
      {
        role: 'user',
        parts: [{ text: promptText }],
      },
    ];

    // 4. Generate Content
    const response = await ai.models.generateContentStream({
      model,
      config,
      contents,
    });

    let finalAudioBuffer: Buffer = Buffer.alloc(0);

    for await (const chunk of response) {
      if (chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData) {
        const inlineData = chunk.candidates[0].content.parts[0].inlineData;
        let chunkBuffer = Buffer.from(inlineData.data || '', 'base64');
        
        let fileExtension = mime.getExtension(inlineData.mimeType || '');
        if (!fileExtension) {
             chunkBuffer = convertToWav(inlineData.data || '', inlineData.mimeType || '');
        }
        
        finalAudioBuffer = Buffer.concat([finalAudioBuffer, chunkBuffer]);
      }
    }

    // 5. Save and Return
    const audioFileName = `speech_${Date.now()}.wav`;
    const audioFilePath = path.join(UPLOAD_DIR, audioFileName);
    
    await writeFile(audioFilePath, finalAudioBuffer);

    const base64Audio = finalAudioBuffer.toString('base64');
    return NextResponse.json({
      success: true,
      text: extractedText,
      audioPath: audioFilePath,
      audioBase64: `data:audio/wav;base64,${base64Audio}`
    });

  } catch (error: any) {
    console.error('Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}