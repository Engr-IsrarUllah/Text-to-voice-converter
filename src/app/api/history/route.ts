// src/app/api/history/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { readdir, unlink, stat } from 'fs/promises';
import path from 'path';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');

// GET: List all files
export async function GET() {
  try {
    const files = await readdir(UPLOAD_DIR);
    
    // Get details for sorting
    const fileDetails = await Promise.all(files.map(async (file) => {
      const filePath = path.join(UPLOAD_DIR, file);
      const stats = await stat(filePath);
      return {
        name: file,
        time: stats.mtime.getTime(),
        size: (stats.size / 1024 / 1024).toFixed(2) + ' MB' // Convert to MB
      };
    }));

    // Sort by newest first
    const sortedFiles = fileDetails.sort((a, b) => b.time - a.time);

    return NextResponse.json({ files: sortedFiles });
  } catch (error) {
    // If folder doesn't exist yet, return empty list
    return NextResponse.json({ files: [] });
  }
}

// DELETE: Delete a specific file
export async function DELETE(req: NextRequest) {
  try {
    const { filename } = await req.json();
    if (!filename) return NextResponse.json({ error: 'Filename required' }, { status: 400 });

    const safeName = path.basename(filename);
    const filePath = path.join(UPLOAD_DIR, safeName);

    await unlink(filePath); // Delete the file from disk

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete file' }, { status: 500 });
  }
}