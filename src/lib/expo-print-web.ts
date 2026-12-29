/** Version web de expo-print : ouvre la fenetre d'impression du navigateur (« Enregistrer en PDF »). */
type PrintOptions = { html?: string };

function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc || !frame.contentWindow) {
    frame.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60000);
  }, 400);
}

export async function printToFileAsync(options: PrintOptions = {}): Promise<{ uri: string; numberOfPages: number }> {
  if (typeof document !== 'undefined' && options.html) printHtml(options.html);
  return { uri: 'web-print', numberOfPages: 1 };
}

export async function printAsync(options: PrintOptions = {}): Promise<void> {
  if (typeof document !== 'undefined' && options.html) printHtml(options.html);
}

export default { printToFileAsync, printAsync };