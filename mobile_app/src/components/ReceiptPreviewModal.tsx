import { useState } from 'react';
import {
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDialog } from '../hooks/useDialog';
import { getInvoicePdfUrl } from '../api/billingApi';
import {
  formatThermalReceiptText,
  printOrShareThermalReceipt,
  type ThermalPaperWidth,
  type ThermalReceiptPayload,
} from '../utils/thermalPrinter';

interface ReceiptPreviewModalProps {
  visible: boolean;
  receipt: ThermalReceiptPayload | null;
  serverInvoiceId?: number;
  customerPhone?: string | null;
  isPendingSync?: boolean;
  onClose: () => void;
}

export function ReceiptPreviewModal({
  visible,
  receipt,
  serverInvoiceId,
  customerPhone,
  isPendingSync,
  onClose,
}: ReceiptPreviewModalProps) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useDialog();
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>('2-inch');

  if (!receipt) {
    return null;
  }

  const formattedText = formatThermalReceiptText(receipt, paperWidth);

  const handleWhatsAppShare = async () => {
    const digitsOnly = (customerPhone ?? '').replace(/\D/g, '');
    const phoneWithCountry = digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly;
    const pdfUrl = serverInvoiceId ? getInvoicePdfUrl(serverInvoiceId) : null;

    const messageLines = [
      `Hello ${receipt.customerName},`,
      `Invoice No: ${receipt.invoiceNumber}`,
      `Date: ${receipt.invoiceDate}`,
      `Grand Total: INR ${receipt.totalAmount}`,
      pdfUrl ? `Download GST Invoice PDF: ${pdfUrl}` : 'Saved offline (pending server sync).',
    ];

    const whatsappUrl = phoneWithCountry
      ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(messageLines.join('\n'))}`
      : `https://wa.me/?text=${encodeURIComponent(messageLines.join('\n'))}`;

    const canOpen = await Linking.canOpenURL(whatsappUrl);
    if (!canOpen) {
      void showAlert({
        title: 'WhatsApp Unavailable',
        message: 'WhatsApp is not installed on this device.',
        variant: 'warning',
      });
      return;
    }

    await Linking.openURL(whatsappUrl);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
          <View>
            <Text style={styles.title}>Thermal Receipt ({receipt.invoiceNumber})</Text>
            {isPendingSync ? <Text style={styles.pendingLabel}>Pending Sync</Text> : null}
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>Done</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formatRow}>
          {(['2-inch', '3-inch'] as const).map((widthOption) => (
            <TouchableOpacity
              key={widthOption}
              onPress={() => setPaperWidth(widthOption)}
              style={[
                styles.formatButton,
                paperWidth === widthOption ? styles.formatButtonActive : null,
              ]}
            >
              <Text
                style={[
                  styles.formatButtonText,
                  paperWidth === widthOption ? styles.formatButtonTextActive : null,
                ]}
              >
                {widthOption === '2-inch' ? '2-inch (58mm)' : '3-inch (80mm)'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView style={styles.previewScroll}>
          <View style={styles.receiptPaper}>
            <Text style={styles.receiptMonospace}>{formattedText}</Text>
          </View>
        </ScrollView>

        <View style={styles.actionsRow}>
          <TouchableOpacity onPress={() => void handleWhatsAppShare()} style={styles.whatsappButton}>
            <Text style={styles.actionText}>WhatsApp PDF</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => void printOrShareThermalReceipt(receipt, paperWidth)}
            style={styles.printButton}
          >
            <Text style={styles.actionText}>Bluetooth Print</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  pendingLabel: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '700',
    color: '#EA580C',
  },
  closeButton: {
    backgroundColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  closeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  formatRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  formatButton: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    alignItems: 'center',
  },
  formatButtonActive: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  formatButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  formatButtonTextActive: {
    color: '#4338CA',
  },
  previewScroll: {
    flex: 1,
    paddingHorizontal: 18,
  },
  receiptPaper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 20,
  },
  receiptMonospace: {
    fontFamily: 'monospace',
    fontSize: 12,
    color: '#0F172A',
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  whatsappButton: {
    flex: 1,
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  printButton: {
    flex: 1,
    backgroundColor: '#4F46E5',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
