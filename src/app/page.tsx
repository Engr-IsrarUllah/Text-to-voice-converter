"use client";

import { useState, useEffect } from "react";

interface FileItem {
  name: string;
  time: number;
  size: string;
}

export default function Home() {
  // Main Converter State
  const [file, setFile] = useState<File | null>(null);
  const [manualText, setManualText] = useState("");
  const [loading, setLoading] = useState(false);
  const [resultText, setResultText] = useState("");
  const [audioSrc, setAudioSrc] = useState<string | null>(null);

  // History State
  const [historyFiles, setHistoryFiles] = useState<FileItem[]>([]);

  // 1. Fetch History on Load
  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const res = await fetch("/api/history");
      const data = await res.json();
      setHistoryFiles(data.files || []);
    } catch (e) {
      console.error("Failed to load history");
    }
  };

  const handleDelete = async (filename: string) => {
    if (!confirm(`Are you sure you want to delete ${filename}?`)) return;

    try {
      const res = await fetch("/api/history", {
        method: "DELETE",
        body: JSON.stringify({ filename }),
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        fetchHistory(); // Refresh list
      } else {
        alert("Failed to delete");
      }
    } catch (e) {
      alert("Error deleting file");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setManualText("");
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setManualText(e.target.value);
    setFile(null);
  };

  const handleConvert = async () => {
    if (!file && !manualText)
      return alert("Please upload a file OR enter text.");

    setLoading(true);
    setAudioSrc(null);
    setResultText("");

    const formData = new FormData();
    if (file) formData.append("file", file);
    else formData.append("text", manualText);

    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setResultText(data.text);
      setAudioSrc(data.audioBase64);
      fetchHistory(); // Refresh history to show the new files
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6 flex flex-col items-center">
      <h1 className="text-4xl font-extrabold mb-8 text-transparent bg-clip-text bg-linear-to-r from-blue-400 to-purple-500">
        AI Multi-Speaker Studio
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 w-full max-w-6xl">
        {/* LEFT COLUMN: CONVERTER */}
        <div className="bg-gray-900 p-8 rounded-2xl shadow-2xl border border-gray-800 h-fit">
          <h2 className="text-xl font-bold mb-4 text-blue-400">
            Create New Audio
          </h2>

          {/* File Upload */}
          <div className="mb-6">
            <div className="relative border-2 border-dashed border-gray-700 rounded-lg p-6 hover:border-blue-500 transition-colors text-center">
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div className="text-gray-400">
                {file ? (
                  <span className="text-green-400 font-bold">{file.name}</span>
                ) : (
                  "Drag & drop PDF/DOCX/TXT"
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center mb-6">
            <div className="h-px bg-gray-700 w-full"></div>
            <span className="px-4 text-gray-500 text-sm font-bold">OR</span>
            <div className="h-px bg-gray-700 w-full"></div>
          </div>

          {/* Text Input */}
          <div className="mb-6">
            <textarea
              value={manualText}
              onChange={handleTextChange}
              placeholder="Type script here..."
              className="w-full h-32 bg-gray-800 rounded-lg p-4 text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 outline-none resize-none"
            />
          </div>

          <button
            onClick={handleConvert}
            disabled={loading || (!file && !manualText)}
            className={`w-full py-4 rounded-xl font-bold text-lg shadow-lg ${
              loading
                ? "bg-gray-700 cursor-not-allowed"
                : "bg-linear-to-r from-blue-600 to-purple-600 hover:from-blue-500"
            }`}
          >
            {loading ? "Processing..." : "Generate Voice"}
          </button>

          {/* Output */}
          {audioSrc && (
            <div className="mt-8 animate-fade-in">
              <h3 className="text-sm font-bold text-gray-400 mb-2 uppercase">
                Result
              </h3>
              <audio controls autoPlay src={audioSrc} className="w-full mb-4" />
              <div className="bg-black bg-opacity-30 p-4 rounded-lg max-h-48 overflow-y-auto text-sm text-gray-300">
                {resultText}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: HISTORY */}
        <div className="bg-gray-900 p-8 rounded-2xl shadow-2xl border border-gray-800 h-fit">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-purple-400">File History</h2>
            <button
              onClick={fetchHistory}
              className="text-sm text-gray-400 hover:text-white"
            >
              Refresh
            </button>
          </div>

          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
            {historyFiles.length === 0 && (
              <p className="text-gray-500 text-center italic">
                No files found.
              </p>
            )}

            {historyFiles.map((f) => (
              <div
                key={f.name}
                className="bg-gray-800 p-4 rounded-lg flex flex-col gap-2 border border-gray-700 hover:border-gray-600 transition-all"
              >
                <div className="flex justify-between items-start">
                  <span
                    className="font-semibold text-sm truncate max-w-[200px]"
                    title={f.name}
                  >
                    {f.name}
                  </span>
                  <span className="text-xs text-gray-500">{f.size}</span>
                </div>

                <div className="flex justify-between items-center mt-2">
                  {/* Play/Download Link */}
                  {f.name.endsWith(".wav") ? (
                    <audio
                      controls
                      src={`/api/files/${f.name}`}
                      className="h-8 w-48"
                    />
                  ) : (
                    <a
                      href={`/api/files/${f.name}`}
                      target="_blank"
                      className="text-xs bg-gray-700 hover:bg-gray-600 px-3 py-1 rounded text-blue-300"
                    >
                      View Document
                    </a>
                  )}

                  {/* Delete Button */}
                  <button
                    onClick={() => handleDelete(f.name)}
                    className="ml-2 text-xs bg-red-900/50 hover:bg-red-600 text-red-200 hover:text-white px-3 py-1.5 rounded transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
