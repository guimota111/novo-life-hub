'use client';

import { useState } from 'react';

export default function HealthUpload() {
  const [status, setStatus] = useState<string>('Arraste um arquivo JSON do Health Auto Export ou selecione manualmente.');

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const response = await fetch('/api/health/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId: 'demo-user', payload }),
      });

      if (!response.ok) {
        throw new Error('Falha ao enviar o arquivo');
      }

      setStatus('Arquivo carregado com sucesso! Os dados foram salvos no Firestore.');
    } catch (error) {
      setStatus('Erro ao processar o arquivo. Verifique o JSON e tente novamente.');
      console.error(error);
    }
  }

  return (
    <div className="panel text-ink">
      <label className="flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed border-ink bg-paper-2 p-6 text-center transition-colors hover:bg-paper">
        <span className="text-lg font-bold text-ink">Upload Health JSON</span>
        <span className="max-w-sm text-sm text-ink-2">Arquivo exportado do Health Auto Export será lido e enviado para o Firestore.</span>
        <input type="file" accept="application/json" className="hidden" onChange={handleFile} />
      </label>
      <p className="mt-4 font-mono text-xs text-ink-2">{status}</p>
    </div>
  );
}
