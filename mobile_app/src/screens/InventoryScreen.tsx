import { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { AxiosError } from 'axios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createProduct,
  deleteProduct,
  deleteProductImage,
  setPrimaryProductImage,
  updateProduct,
  uploadProductImages,
  type LocalPickedImageAsset,
} from '../api/productApi';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { PendingSyncBadge } from '../components/PendingSyncBadge';
import { useAuth } from '../hooks/useAuth';
import { useDialog } from '../hooks/useDialog';
import { useOfflineSync } from '../hooks/useOfflineSync';
import type { LocalProduct, ProductFormPayload, ProductImageRecord } from '../types';
import { PRESET_PRODUCT_UNITS } from '../utils/productUnits';

type InventoryFilter = 'all' | 'low_stock' | 'expiring';

const MAX_IMAGES = 5;

function isExpiringSoon(expiryDate: string | null): boolean {
  if (!expiryDate) {
    return false;
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + 30);
  return new Date(expiryDate) <= cutoff;
}

function generateNumericBarcode(): string {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
  return `890${digits}0`;
}

function generateSkuCode(): string {
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `KS-${randomPart}`;
}

function formatLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function InventoryScreen() {
  const insets = useSafeAreaInsets();
  const { hasPermission, refreshUserProfile } = useAuth();
  const { showAlert, showConfirm, showToast } = useDialog();
  const {
    isOnline,
    isSyncing,
    pendingSyncCount,
    products,
    refreshMasterCache,
    syncPendingBillsNow,
  } = useOfflineSync();

  const canManageProducts = hasPermission('products.manage');
  const canViewCost = hasPermission('products.cost_view') || hasPermission('products.manage');

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<InventoryFilter>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [scanTarget, setScanTarget] = useState<'barcode' | 'sku' | null>(null);
  const [datePickerTarget, setDatePickerTarget] = useState<'mfg' | 'expiry' | null>(null);

  const [existingImages, setExistingImages] = useState<ProductImageRecord[]>([]);
  const [queuedAssets, setQueuedAssets] = useState<LocalPickedImageAsset[]>([]);

  const [nameInput, setNameInput] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [skuInput, setSkuInput] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [manufacturingInput, setManufacturingInput] = useState('');
  const [expiryInput, setExpiryInput] = useState('');
  const [unitInput, setUnitInput] = useState('pcs');
  const [isCustomUnit, setIsCustomUnit] = useState(false);
  const [purchasePriceInput, setPurchasePriceInput] = useState('0');
  const [sellingPriceInput, setSellingPriceInput] = useState('0');
  const [mrpInput, setMrpInput] = useState('');
  const [stockInput, setStockInput] = useState('0');
  const [lowStockInput, setLowStockInput] = useState('5');
  const [gstPercentInput, setGstPercentInput] = useState('18');

  const filteredProducts = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();

    return products.filter((product) => {
      const matchesQuery =
        normalized.length === 0 ||
        product.product_name.toLowerCase().includes(normalized) ||
        (product.barcode ?? '').toLowerCase().includes(normalized) ||
        (product.sku ?? '').toLowerCase().includes(normalized);

      if (!matchesQuery) {
        return false;
      }

      if (activeFilter === 'low_stock') {
        return Number(product.stock_quantity) <= Number(product.low_stock_threshold);
      }

      if (activeFilter === 'expiring') {
        return isExpiringSoon(product.expiry_date);
      }

      return true;
    });
  }, [products, searchQuery, activeFilter]);

  const totalImagesCount = existingImages.length + queuedAssets.length;
  const remainingSlots = Math.max(0, MAX_IMAGES - totalImagesCount);

  const purchaseValue = Number(purchasePriceInput) || 0;
  const sellingValue = Number(sellingPriceInput) || 0;
  const profitAmount = sellingValue - purchaseValue;
  const profitPercent = purchaseValue > 0 ? ((profitAmount / purchaseValue) * 100).toFixed(1) : '0.0';

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshUserProfile(), refreshMasterCache()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const openCreateModal = () => {
    setEditingProductId(null);
    setFieldErrors({});
    setExistingImages([]);
    setQueuedAssets([]);
    setNameInput('');
    setBarcodeInput('');
    setSkuInput('');
    setBatchInput('');
    setManufacturingInput('');
    setExpiryInput('');
    setUnitInput('pcs');
    setIsCustomUnit(false);
    setPurchasePriceInput('0');
    setSellingPriceInput('0');
    setMrpInput('');
    setStockInput('0');
    setLowStockInput('5');
    setGstPercentInput('18');
    setIsModalVisible(true);
  };

  const openEditModal = (product: LocalProduct) => {
    const initialUnit = product.unit || 'pcs';
    const matchesPresetUnit = (PRESET_PRODUCT_UNITS as readonly string[]).includes(initialUnit);
    setEditingProductId(product.id);
    setFieldErrors({});
    setExistingImages([]);
    setQueuedAssets([]);
    setNameInput(product.product_name);
    setBarcodeInput(product.barcode ?? '');
    setSkuInput(product.sku ?? '');
    setBatchInput(product.batch_number ?? '');
    setManufacturingInput(product.manufacturing_date ? product.manufacturing_date.slice(0, 10) : '');
    setExpiryInput(product.expiry_date ? product.expiry_date.slice(0, 10) : '');
    setUnitInput(initialUnit);
    setIsCustomUnit(!matchesPresetUnit);
    setPurchasePriceInput(product.purchase_price ?? '');
    setSellingPriceInput(product.selling_price);
    setMrpInput(product.mrp ?? '');
    setStockInput(product.stock_quantity);
    setLowStockInput(product.low_stock_threshold);
    setGstPercentInput(product.gst_percent);
    setIsModalVisible(true);
  };

  const handlePickFromGallery = async () => {
    if (remainingSlots <= 0) {
      showToast(`Maximum ${MAX_IMAGES} images allowed per product.`, 'warning');
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      void showAlert({
        title: 'Permission Needed',
        message: 'Allow gallery access to attach product images.',
        variant: 'warning',
      });
      return;
    }

    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
      quality: 0.6,
    });

    if (!pickerResult.canceled) {
      const nextAssets = pickerResult.assets.slice(0, remainingSlots).map((asset) => ({
        uri: asset.uri,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
      }));
      setQueuedAssets((previous) => [...previous, ...nextAssets]);
    }
  };

  const handleTakePhoto = async () => {
    if (remainingSlots <= 0) {
      showToast(`Maximum ${MAX_IMAGES} images allowed per product.`, 'warning');
      return;
    }

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      void showAlert({
        title: 'Camera Permission Needed',
        message: 'Allow camera access to capture product photos.',
        variant: 'warning',
      });
      return;
    }

    const captureResult = await ImagePicker.launchCameraAsync({
      quality: 0.6,
    });

    if (!captureResult.canceled && captureResult.assets[0]) {
      const photo = captureResult.assets[0];
      setQueuedAssets((previous) => [
        ...previous,
        { uri: photo.uri, fileName: photo.fileName, mimeType: photo.mimeType },
      ]);
    }
  };

  const handleSetPrimaryExisting = async (imageId: number) => {
    if (editingProductId === null) {
      return;
    }

    try {
      const updatedProduct = await setPrimaryProductImage(editingProductId, imageId);
      setExistingImages(updatedProduct.images ?? []);
      await refreshMasterCache();
      showToast('Primary cover image updated.', 'success');
    } catch {
      showToast('Could not update primary image.', 'error');
    }
  };

  const handleDeleteExistingImage = async (imageId: number) => {
    if (editingProductId === null) {
      return;
    }

    const confirmed = await showConfirm({
      title: 'Delete Image',
      message: 'Remove this product photo permanently?',
      confirmText: 'Delete',
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      const updatedProduct = await deleteProductImage(editingProductId, imageId);
      setExistingImages(updatedProduct.images ?? []);
      await refreshMasterCache();
      showToast('Product image deleted.', 'success');
    } catch {
      showToast('Could not delete product image.', 'error');
    }
  };

  const handleDatePickerChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    const activeTarget = datePickerTarget;

    if (Platform.OS === 'android') {
      setDatePickerTarget(null);
    }

    if (event.type === 'set' && selectedDate) {
      const formatted = formatLocalDateInput(selectedDate);
      if (activeTarget === 'mfg') {
        setManufacturingInput(formatted);
      } else {
        setExpiryInput(formatted);
      }
      if (Platform.OS === 'ios') {
        setDatePickerTarget(null);
      }
    } else if (event.type === 'dismissed') {
      setDatePickerTarget(null);
    }
  };

  const handleSaveProduct = async () => {
    if (!isOnline) {
      void showAlert({
        title: 'Offline',
        message: 'Connect to the internet to add or edit products.',
        variant: 'warning',
      });
      return;
    }

    if (!nameInput.trim()) {
      void showAlert({
        title: 'Required Field',
        message: 'Product name is required.',
        variant: 'warning',
      });
      return;
    }

    setFieldErrors({});
    const basePayload: Partial<ProductFormPayload> = {
      name: nameInput.trim(),
      barcode: barcodeInput.trim() || undefined,
      sku: skuInput.trim() || undefined,
      batch_number: batchInput.trim() || undefined,
      manufacturing_date: manufacturingInput.trim() || undefined,
      expiry_date: expiryInput.trim() || undefined,
      unit: unitInput.trim() || 'pcs',
      selling_price: Math.max(0, Number(sellingPriceInput) || 0),
      mrp: mrpInput.trim() === '' ? null : Math.max(0, Number(mrpInput) || 0),
      stock_quantity: Math.max(0, Number(stockInput) || 0),
      low_stock_threshold: Math.max(0, Number(lowStockInput) || 0),
      gst_percent: Math.min(100, Math.max(0, Number(gstPercentInput) || 0)),
      is_active: true,
    };

    if (canViewCost && purchasePriceInput.trim() !== '') {
      basePayload.purchase_price = Math.max(0, Number(purchasePriceInput) || 0);
    }

    setIsSaving(true);
    try {
      const savedProduct =
        editingProductId !== null
          ? await updateProduct(editingProductId, basePayload)
          : await createProduct({
              ...(basePayload as ProductFormPayload),
              purchase_price: basePayload.purchase_price ?? 0,
            });

      if (queuedAssets.length > 0) {
        await uploadProductImages(savedProduct.id, queuedAssets);
      }

      setIsModalVisible(false);
      await refreshMasterCache();
      showToast(
        editingProductId !== null ? 'Product updated successfully.' : 'Product created successfully.',
        'success'
      );
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        const data = error.response?.data as
          | { message?: string; errors?: Record<string, string[]> }
          | undefined;

        const mappedErrors: Record<string, string> = {};
        if (data?.errors) {
          Object.entries(data.errors).forEach(([key, messages]) => {
            if (messages[0]) {
              mappedErrors[key] = messages[0];
            }
          });
        }
        setFieldErrors(mappedErrors);

        void showAlert({
          title: 'Save Failed',
          message: data?.message ?? 'Could not save product.',
          variant: 'error',
        });
      } else {
        void showAlert({
          title: 'Save Failed',
          message: 'Could not save product.',
          variant: 'error',
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProduct = async (product: LocalProduct) => {
    if (!isOnline) {
      void showAlert({
        title: 'Offline',
        message: 'Connect to the internet to delete products.',
        variant: 'warning',
      });
      return;
    }

    const confirmed = await showConfirm({
      title: 'Delete Product',
      message: `Remove "${product.product_name}" from inventory?`,
      confirmText: 'Delete',
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      await deleteProduct(product.id);
      await refreshMasterCache();
      showToast(`Deleted "${product.product_name}".`, 'success');
    } catch {
      showToast('Unable to delete product.', 'error');
    }
  };

  const activePickerDateString = datePickerTarget === 'mfg' ? manufacturingInput : expiryInput;
  const parsedPickerDate = /^\d{4}-\d{2}-\d{2}$/.test(activePickerDateString)
    ? new Date(`${activePickerDateString}T00:00:00`)
    : new Date();

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Text style={styles.title}>Inventory</Text>
        <View style={styles.headerActions}>
          <PendingSyncBadge
            pendingCount={pendingSyncCount}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onSyncPress={() => void syncPendingBillsNow()}
          />
          {canManageProducts ? (
            <TouchableOpacity onPress={openCreateModal} style={styles.addButton}>
              <Text style={styles.addButtonText}>+ Add</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <TextInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search by name, barcode, or SKU..."
        style={styles.searchInput}
      />

      <View style={styles.filterRow}>
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'low_stock', label: 'Low Stock' },
            { key: 'expiring', label: 'Expiring' },
          ] as const
        ).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            onPress={() => setActiveFilter(tab.key)}
            style={[styles.filterChip, activeFilter === tab.key ? styles.filterChipActive : null]}
          >
            <Text
              style={[
                styles.filterText,
                activeFilter === tab.key ? styles.filterTextActive : null,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => void handleRefresh()} />
        }
        ListEmptyComponent={<Text style={styles.emptyText}>No matching products found.</Text>}
        renderItem={({ item }) => {
          const isLowStock = Number(item.stock_quantity) <= Number(item.low_stock_threshold);
          const nearExpiry = isExpiringSoon(item.expiry_date);

          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                {item.thumbnail_url ? (
                  <Image source={{ uri: item.thumbnail_url }} style={styles.thumbnail} />
                ) : (
                  <View style={styles.thumbnailPlaceholder}>
                    <Ionicons name="image-outline" size={20} color="#94A3B8" />
                  </View>
                )}

                <View style={styles.cardInfo}>
                  <Text style={styles.productName}>{item.product_name}</Text>
                  <Text style={styles.metaText}>
                    Barcode: {item.barcode ?? '-'} • SKU: {item.sku ?? '-'}
                  </Text>
                  <Text style={[styles.metaText, nearExpiry ? styles.expiryWarn : null]}>
                    GST {item.gst_percent}%
                    {item.manufacturing_date ? ` • Mfg: ${item.manufacturing_date.slice(0, 10)}` : ''}
                    {item.expiry_date ? ` • Exp: ${item.expiry_date.slice(0, 10)}` : ''}
                  </Text>
                  {canViewCost && item.purchase_price !== null && item.purchase_price !== undefined ? (
                    <Text style={styles.metaText}>Cost: INR {item.purchase_price}</Text>
                  ) : null}
                </View>

                <View style={styles.rightCol}>
                  <Text style={styles.priceText}>INR {item.selling_price}</Text>
                  <Text style={[styles.stockBadge, isLowStock ? styles.stockLow : styles.stockOk]}>
                    {item.stock_quantity} {item.unit}
                  </Text>
                </View>
              </View>

              {canManageProducts ? (
                <View style={styles.cardActions}>
                  <TouchableOpacity onPress={() => openEditModal(item)} style={styles.editButton}>
                    <Text style={styles.editText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleDeleteProduct(item)}
                    style={styles.deleteButton}
                  >
                    <Text style={styles.deleteText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          );
        }}
      />

      {/* Add / Edit Product Modal */}
      <Modal
        visible={isModalVisible}
        animationType="slide"
        onRequestClose={() => setIsModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={[styles.modalHeader, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
            <Text style={styles.modalTitle}>
              {editingProductId !== null ? 'Edit Product' : 'Add Product'}
            </Text>
            <TouchableOpacity onPress={() => setIsModalVisible(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {/* Multiple Product Images */}
            <View style={styles.imageSection}>
              <Text style={styles.fieldLabel}>
                Product Images ({totalImagesCount}/{MAX_IMAGES})
              </Text>
              <Text style={styles.imageHint}>
                Optional • 1:1 Square (800×800px recommended)
              </Text>
              <View style={styles.imageButtonsRow}>
                <TouchableOpacity onPress={() => void handleTakePhoto()} style={styles.mediaButton}>
                  <Ionicons name="camera-outline" size={16} color="#4338CA" />
                  <Text style={styles.mediaButtonText}>Camera</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handlePickFromGallery()}
                  style={styles.mediaButton}
                >
                  <Ionicons name="images-outline" size={16} color="#4338CA" />
                  <Text style={styles.mediaButtonText}>Gallery</Text>
                </TouchableOpacity>
              </View>

              {existingImages.length > 0 || queuedAssets.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageStrip}>
                  {existingImages.map((image) => (
                    <View key={image.id} style={styles.imageTile}>
                      <Image source={{ uri: image.image_url }} style={styles.previewImage} />
                      <View style={styles.imageTileActions}>
                        {!image.is_primary ? (
                          <TouchableOpacity onPress={() => void handleSetPrimaryExisting(image.id)}>
                            <Text style={styles.primaryAction}>Cover</Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={styles.primaryTag}>Primary</Text>
                        )}
                        <TouchableOpacity onPress={() => void handleDeleteExistingImage(image.id)}>
                          <Text style={styles.removeImageText}>Del</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}

                  {queuedAssets.map((asset, index) => (
                    <View key={`${asset.uri}-${index}`} style={styles.imageTile}>
                      <Image source={{ uri: asset.uri }} style={styles.previewImage} />
                      <TouchableOpacity
                        onPress={() =>
                          setQueuedAssets((previous) =>
                            previous.filter((_, itemIndex) => itemIndex !== index)
                          )
                        }
                        style={styles.removeNewBtn}
                      >
                        <Text style={styles.removeImageText}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              ) : null}
            </View>

            <Text style={styles.fieldLabel}>Product Name *</Text>
            <TextInput value={nameInput} onChangeText={setNameInput} style={styles.fieldInput} />

            {/* Barcode: Manual + Scan + Auto-Generate */}
            <Text style={styles.fieldLabel}>Barcode (Manual or Scan)</Text>
            <View style={styles.inlineRow}>
              <TextInput
                value={barcodeInput}
                onChangeText={setBarcodeInput}
                placeholder="8901234567890"
                style={[styles.fieldInput, styles.inlineFlex]}
              />
              <TouchableOpacity
                onPress={() => setScanTarget('barcode')}
                style={styles.iconActionButton}
              >
                <Ionicons name="barcode-outline" size={20} color="#0F172A" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setBarcodeInput(generateNumericBarcode())}
                style={styles.iconActionButton}
              >
                <Ionicons name="sparkles-outline" size={18} color="#4F46E5" />
              </TouchableOpacity>
            </View>
            {fieldErrors.barcode ? <Text style={styles.fieldError}>{fieldErrors.barcode}</Text> : null}

            {/* SKU: Manual + Scan + Auto-Generate */}
            <Text style={styles.fieldLabel}>SKU (Manual or Scan)</Text>
            <View style={styles.inlineRow}>
              <TextInput
                value={skuInput}
                onChangeText={setSkuInput}
                placeholder="SKU-1001"
                style={[styles.fieldInput, styles.inlineFlex]}
              />
              <TouchableOpacity onPress={() => setScanTarget('sku')} style={styles.iconActionButton}>
                <Ionicons name="scan-outline" size={20} color="#0F172A" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSkuInput(generateSkuCode())}
                style={styles.iconActionButton}
              >
                <Ionicons name="sparkles-outline" size={18} color="#4F46E5" />
              </TouchableOpacity>
            </View>
            {fieldErrors.sku ? <Text style={styles.fieldError}>{fieldErrors.sku}</Text> : null}

            <Text style={styles.fieldLabel}>Batch Number</Text>
            <TextInput value={batchInput} onChangeText={setBatchInput} style={styles.fieldInput} />

            {/* Manufacturing Date: Manual Input + Calendar Picker */}
            <Text style={styles.fieldLabel}>Manufacturing Date (Optional)</Text>
            <View style={styles.inlineRow}>
              <TextInput
                value={manufacturingInput}
                onChangeText={setManufacturingInput}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                style={[styles.fieldInput, styles.inlineFlex]}
              />
              <TouchableOpacity
                onPress={() => setDatePickerTarget('mfg')}
                style={styles.iconActionButton}
              >
                <Ionicons name="calendar-outline" size={20} color="#4F46E5" />
              </TouchableOpacity>
            </View>
            {fieldErrors.manufacturing_date ? (
              <Text style={styles.fieldError}>{fieldErrors.manufacturing_date}</Text>
            ) : null}

            {/* Expiry Date: Manual Input + Calendar Picker */}
            <Text style={styles.fieldLabel}>Expiry Date (Type or Calendar)</Text>
            <View style={styles.inlineRow}>
              <TextInput
                value={expiryInput}
                onChangeText={setExpiryInput}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                style={[styles.fieldInput, styles.inlineFlex]}
              />
              <TouchableOpacity
                onPress={() => setDatePickerTarget('expiry')}
                style={styles.iconActionButton}
              >
                <Ionicons name="calendar-outline" size={20} color="#4F46E5" />
              </TouchableOpacity>
            </View>
            {fieldErrors.expiry_date ? (
              <Text style={styles.fieldError}>{fieldErrors.expiry_date}</Text>
            ) : null}

            {datePickerTarget !== null ? (
              <DateTimePicker
                value={parsedPickerDate}
                mode="date"
                display="default"
                onChange={handleDatePickerChange}
              />
            ) : null}

            {/* Unit Preset Chips + Custom */}
            <Text style={styles.fieldLabel}>Unit *</Text>
            <View style={styles.unitChipsContainer}>
              {PRESET_PRODUCT_UNITS.map((unitOption) => {
                const isSelected = !isCustomUnit && unitInput === unitOption;
                return (
                  <TouchableOpacity
                    key={unitOption}
                    onPress={() => {
                      setIsCustomUnit(false);
                      setUnitInput(unitOption);
                    }}
                    style={[styles.unitChip, isSelected ? styles.unitChipActive : null]}
                  >
                    <Text
                      style={[styles.unitChipText, isSelected ? styles.unitChipTextActive : null]}
                    >
                      {unitOption}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                onPress={() => {
                  const matchesPreset = (PRESET_PRODUCT_UNITS as readonly string[]).includes(
                    unitInput
                  );
                  setIsCustomUnit(true);
                  if (matchesPreset) {
                    setUnitInput('');
                  }
                }}
                style={[styles.unitChip, isCustomUnit ? styles.unitChipActive : null]}
              >
                <Text style={[styles.unitChipText, isCustomUnit ? styles.unitChipTextActive : null]}>
                  Custom
                </Text>
              </TouchableOpacity>
            </View>
            {isCustomUnit ? (
              <TextInput
                value={unitInput}
                onChangeText={setUnitInput}
                maxLength={20}
                placeholder="Enter custom unit (e.g. jar, bundle)"
                style={styles.fieldInput}
              />
            ) : null}

            {canViewCost ? (
              <>
                <Text style={styles.fieldLabel}>
                  Purchase Price (INR) {editingProductId !== null ? '(optional)' : ''}
                </Text>
                <TextInput
                  value={purchasePriceInput}
                  onChangeText={setPurchasePriceInput}
                  keyboardType="decimal-pad"
                  placeholder={editingProductId !== null ? 'Leave blank to keep existing' : '0.00'}
                  style={styles.fieldInput}
                />
              </>
            ) : null}

            <Text style={styles.fieldLabel}>Selling Price (INR)</Text>
            <TextInput
              value={sellingPriceInput}
              onChangeText={setSellingPriceInput}
              keyboardType="decimal-pad"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>MRP (INR)</Text>
            <TextInput
              value={mrpInput}
              onChangeText={setMrpInput}
              keyboardType="decimal-pad"
              placeholder="Optional"
              style={styles.fieldInput}
            />

            {canViewCost && purchasePriceInput.trim() !== '' ? (
              <View style={styles.marginBox}>
                <Text style={styles.marginText}>
                  Profit Margin: INR {profitAmount.toFixed(2)} ({profitPercent}%)
                </Text>
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>Stock Quantity</Text>
            <TextInput
              value={stockInput}
              onChangeText={setStockInput}
              keyboardType="decimal-pad"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Low Stock Threshold</Text>
            <TextInput
              value={lowStockInput}
              onChangeText={setLowStockInput}
              keyboardType="decimal-pad"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>GST %</Text>
            <TextInput
              value={gstPercentInput}
              onChangeText={setGstPercentInput}
              keyboardType="decimal-pad"
              style={styles.fieldInput}
            />

            <TouchableOpacity
              onPress={() => void handleSaveProduct()}
              disabled={isSaving}
              style={[styles.saveButton, isSaving ? styles.saveButtonDisabled : null]}
            >
              <Text style={styles.saveButtonText}>
                {isSaving
                  ? 'Saving...'
                  : editingProductId !== null
                    ? 'Update Product'
                    : 'Save Product'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>

      <BarcodeScannerModal
        visible={scanTarget !== null}
        onClose={() => setScanTarget(null)}
        onBarcodeScanned={(scannedValue) => {
          if (scanTarget === 'sku') {
            setSkuInput(scannedValue);
          } else {
            setBarcodeInput(scannedValue);
          }
          showToast(`${scanTarget === 'sku' ? 'SKU' : 'Barcode'} scanned`, 'success');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  searchInput: {
    margin: 16,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 10 },
  filterChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
  filterText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 32, fontSize: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumbnail: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#F1F5F9' },
  thumbnailPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: { flex: 1 },
  productName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  metaText: { fontSize: 12, color: '#64748B', marginTop: 2 },
  expiryWarn: { color: '#BE123C', fontWeight: '600' },
  rightCol: { alignItems: 'flex-end', gap: 6 },
  priceText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  stockBadge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  stockLow: { backgroundColor: '#FEF3C7', color: '#92400E' },
  stockOk: { backgroundColor: '#DCFCE7', color: '#166534' },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  editButton: {
    borderWidth: 1,
    borderColor: '#C7D2FE',
    backgroundColor: '#EEF2FF',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  editText: { fontSize: 12, fontWeight: '700', color: '#4338CA' },
  deleteButton: {
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  deleteText: { fontSize: 12, fontWeight: '700', color: '#B91C1C' },
  modalContainer: { flex: 1, backgroundColor: '#F8FAFC' },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    paddingHorizontal: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  cancelText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
  modalBody: { flex: 1, padding: 18 },
  imageSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 14,
  },
  imageHint: { fontSize: 11, color: '#64748B', marginBottom: 4 },
  imageButtonsRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  mediaButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    paddingVertical: 9,
  },
  mediaButtonText: { fontSize: 13, fontWeight: '700', color: '#4338CA' },
  imageStrip: { marginTop: 10 },
  imageTile: {
    width: 76,
    marginRight: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  previewImage: { width: 76, height: 76 },
  imageTileActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  primaryTag: { fontSize: 10, fontWeight: '800', color: '#4F46E5' },
  primaryAction: { fontSize: 10, fontWeight: '700', color: '#475569' },
  removeImageText: { fontSize: 10, fontWeight: '700', color: '#DC2626' },
  removeNewBtn: { alignItems: 'center', paddingVertical: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  fieldInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  inlineFlex: { flex: 1, marginBottom: 8 },
  iconActionButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  fieldError: { color: '#DC2626', fontSize: 12, fontWeight: '600', marginBottom: 8 },
  unitChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 12,
  },
  unitChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  unitChipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  unitChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  unitChipTextActive: { color: '#FFFFFF' },
  marginBox: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  marginText: { fontSize: 12, fontWeight: '700', color: '#065F46' },
  saveButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 36,
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
