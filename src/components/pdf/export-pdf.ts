/** Renders the scorecard HTML to a PDF file and opens the share sheet. */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export async function exportScorecardPdf(html: string): Promise<boolean> {
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) {
    return false;
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Save scorecard PDF',
    UTI: 'com.adobe.pdf',
  });
  return true;
}
