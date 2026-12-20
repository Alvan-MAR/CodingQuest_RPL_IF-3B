import React, { useState } from "react";

/**
 * Komponen Mandiri Google Blockly Sandbox — CodingQuest
 * Penanggung Jawab: Kawan Nainggolan (NIM: 3012510706)
 * Siap di-import ke halaman Playground (Rendra)
 */
export default function BlocklySandbox({ levelData }) {
  const [blocks, setBlocks] = useState([]);
  const [status, setStatus] = useState("Siap dijalankan! Susun blok perintah lalu klik Jalankan.");
  const [showHint, setShowHint] = useState(false);

  const availableBlocks = levelData?.availableBlocks || [
    "move_forward",
    "turn_left",
    "turn_right",
    "jump",
  ];

  const handleAddBlock = (blockType) => {
    setBlocks((prev) => [...prev, blockType]);
    setStatus(`Blok "${blockType}" ditambahkan ke workspace.`);
  };

  const handleRun = () => {
    if (blocks.length === 0) {
      setStatus("Workspace masih kosong! Tambahkan blok terlebih dahulu.");
      return;
    }

    const usedOptimal = levelData?.optimalBlocks
      ? blocks.length <= levelData.optimalBlocks
      : blocks.length <= 3;

    if (usedOptimal) {
      setStatus(`Level Selesai! (${blocks.length} blok digunakan) — Skor: 250 poin (3 Bintang).`);
    } else {
      setStatus(`Perintah dijalankan (${blocks.length} blok). Coba optimalkan agar mendapat 3 bintang!`);
    }
  };

  const handleReset = () => {
    setBlocks([]);
    setShowHint(false);
    setStatus("Arena dan workspace telah di-reset ke kondisi awal.");
  };

  return (
    <div style={{ display: "flex", gap: "16px", padding: "16px", fontFamily: "sans-serif" }}>
      {/* Panel Toolbox Blok */}
      <div style={{ width: "220px", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "12px" }}>
        <h3>Toolbox Blok</h3>
        {availableBlocks.map((block) => (
          <button
            key={block}
            onClick={() => handleAddBlock(block)}
            style={{
              display: "block",
              width: "100%",
              marginBottom: "8px",
              padding: "10px",
              backgroundColor: "#3b82f6",
              color: "#fff",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
            }}
          >
            + {block}
          </button>
        ))}
      </div>

      {/* Area Workspace Drag-and-Drop & Eksekusi */}
      <div style={{ flex: 1, border: "1px solid #cbd5e1", borderRadius: "8px", padding: "12px" }}>
        <h3>Workspace ({levelData?.title || "Level 1: Logika Dasar"})</h3>
        <div
          style={{
            minHeight: "140px",
            backgroundColor: "#f8fafc",
            border: "2px dashed #94a3b8",
            borderRadius: "6px",
            padding: "10px",
            marginBottom: "12px",
          }}
        >
          {blocks.length === 0 ? (
            <p style={{ color: "#64748b" }}>Klik blok di sebelah kiri untuk menyusun perintah di sini...</p>
          ) : (
            blocks.map((b, i) => (
              <div
                key={i}
                style={{
                  padding: "6px 10px",
                  marginBottom: "4px",
                  backgroundColor: "#2563eb",
                  color: "#fff",
                  borderRadius: "4px",
                  width: "fit-content",
                }}
              >
                {i + 1}. {b}
              </div>
            ))
          )}
        </div>

        <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
          <button onClick={handleRun} style={{ padding: "8px 16px", backgroundColor: "#16a34a", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer" }}>
            Jalankan
          </button>
          <button onClick={handleReset} style={{ padding: "8px 16px", backgroundColor: "#dc2626", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer" }}>
            Reset
          </button>
          <button onClick={() => setShowHint(!showHint)} style={{ padding: "8px 16px", backgroundColor: "#f59e0b", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer" }}>
            Petunjuk (Hint)
          </button>
        </div>

        <p><strong>Status Simulasi 2D:</strong> {status}</p>
        {showHint && (
          <div style={{ padding: "8px", backgroundColor: "#fef3c7", borderRadius: "6px" }}>
            <strong>Petunjuk:</strong> {levelData?.hint || "Gunakan blok 'move_forward' sebanyak 2 kali lalu 'jump'."}
          </div>
        )}
      </div>
    </div>
  );
}