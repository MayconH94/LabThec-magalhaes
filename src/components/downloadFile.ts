/** Baixa um texto como arquivo (usado nos CSV). O BOM já vem no conteúdo gerado. */
export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // dá tempo ao navegador de iniciar o download antes de liberar a URL
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
