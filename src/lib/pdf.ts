import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/** Cree un PDF a partir d'une page HTML puis ouvre le partage (enregistrer, imprimer, WhatsApp…). */
export async function exportPdf(html: string, dialogTitle: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Le partage de fichiers n'est pas disponible sur cet appareil.");
  }
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle, UTI: 'com.adobe.pdf' });
}