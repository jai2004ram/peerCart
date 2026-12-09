import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Image,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../lib/supabase';
import { uploadListingImage } from '../lib/r2Upload';
import { invalidateCache } from '../lib/cache';
import { ListingCategory } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { theme } from '../theme';

const CATEGORIES: { label: string; value: ListingCategory }[] = [
  { label: 'Notes & PYQs 📝', value: 'notes' },
  { label: 'Textbooks & Novels 📚', value: 'books' },
  { label: 'Electronics & Gadgets 💻', value: 'electronics' },
  { label: 'Stationery & Lab Gear ✏️', value: 'stationery' },
  { label: 'Hostel & Room Gear 🛏️', value: 'hostel_gear' },
  { label: 'Cycles & Sports 🚲', value: 'cycles' },
  { label: 'Fashion & Accessories 👕', value: 'fashion' },
  { label: 'Instruments & Art 🎸', value: 'instruments' },
  { label: 'Mobile & Electronics 📱', value: 'mobile_electronics' },
  { label: 'Furniture & Appliances 🪑', value: 'furniture_appliances' },
  { label: 'Clothing & Footwear 👟', value: 'clothing_footwear' },
  { label: 'Daily Essentials 🧴', value: 'daily_essentials' },
  { label: 'Other 📦', value: 'other' },
];

interface SelectedPhoto {
  uri: string;
  base64?: string | null;
}

export const CreateListingScreen: React.FC<{
  onClose: () => void;
  onSuccess: () => void;
}> = ({ onClose, onSuccess }) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [meetupLocation, setMeetupLocation] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<ListingCategory>('notes');
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const pickImage = async () => {
    if (photos.length >= 2) {
      showToast('Maximum 2 images allowed per listing', 'info');
      return;
    }

    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        showToast('Permission to access photos is required', 'error');
        return;
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPhotos((prev) => [
        ...prev,
        {
          uri: asset.uri,
          base64: asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null,
        },
      ]);
    }
  };

  const removeImage = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  // Upload to Supabase Storage, and fallback to data URI so photos NEVER fail to show
  const uploadImages = async (listingId: string): Promise<string[]> => {
    const finalUrls: string[] = [];

    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      let uploadedToStorage = false;

      try {
        const publicUrl = await uploadListingImage(user!.id, photo.uri, i);
        finalUrls.push(publicUrl);
        uploadedToStorage = true;
      } catch (e) {
        console.warn('Storage upload error, using direct inline fallback:', e);
      }

      // If storage bucket isn't created or failed, use base64 data-URI as fail-safe!
      if (!uploadedToStorage) {
        if (photo.base64) {
          finalUrls.push(photo.base64);
        } else {
          finalUrls.push(photo.uri);
        }
      }
    }

    return finalUrls;
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      showToast('Please enter a title for your product or notes', 'error');
      return;
    }

    if (!user || !profile) {
      showToast('Please complete your profile first', 'error');
      return;
    }

    const collegeId = profile.college_id;
    if (!collegeId) {
      showToast('Please add your college in your profile first', 'error');
      return;
    }

    setLoading(true);
    try {
      const numPrice = price.trim() === '' ? 0 : parseFloat(price);

      // 1. Insert listing row
      const { data: newListing, error: listingError } = await supabase
        .from('listings')
        .insert({
          seller_id: user.id,
          college_id: collegeId,
          title: title.trim(),
          description: description.trim() || null,
          meetup_location: meetupLocation.trim() || null,
          price: isNaN(numPrice) ? 0 : numPrice,
          category,
          status: 'available',
          images: [],
        })
        .select('id')
        .single();

      if (listingError || !newListing) throw listingError;

      // 2. Upload images if selected
      if (photos.length > 0) {
        setUploading(true);
        const imageUrls = await uploadImages(newListing.id);
        if (imageUrls.length > 0) {
          await supabase
            .from('listings')
            .update({ images: imageUrls })
            .eq('id', newListing.id);
        }
        setUploading(false);
      }

      showToast('Listing published successfully! 🎉', 'success');
      onSuccess();
    } catch (err: any) {
      showToast(err?.message || 'Failed to publish listing', 'error');
    } finally {
      setLoading(false);
      setUploading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>List an Item or Notes</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Photos (1:1 Ratio Preview) */}
        <View style={styles.field}>
          <Text style={styles.label}>Product Photos (1:1 aspect ratio)</Text>
          <View style={styles.imageRow}>
            {photos.map((item, idx) => (
              <View key={idx} style={styles.imageThumbContainer}>
                <Image source={{ uri: item.uri }} style={styles.imageThumb} />
                <TouchableOpacity
                  style={styles.removeImageBtn}
                  onPress={() => removeImage(idx)}
                >
                  <Text style={styles.removeImageText}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
            {photos.length < 2 && (
              <TouchableOpacity style={styles.addImageBox} onPress={pickImage}>
                <Text style={styles.addImageIcon}>📷</Text>
                <Text style={styles.addImageText}>Add Photo</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Title */}
        <View style={styles.field}>
          <Text style={styles.label}>Product / Notes Title *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Acoustic Guitar, 3rd Sem OS Notes, Casio FX-991EX"
            placeholderTextColor={theme.colors.textMuted}
            value={title}
            onChangeText={setTitle}
          />
        </View>

        {/* Category Dropdown */}
        <View style={styles.field}>
          <Text style={styles.label}>Category *</Text>
          <TouchableOpacity
            style={styles.dropdownBtn}
            onPress={() => setCategoryDropdownOpen((prev) => !prev)}
            activeOpacity={0.8}
          >
            <Text style={styles.dropdownBtnText}>
              {CATEGORIES.find((c) => c.value === category)?.label || 'Select Category'}
            </Text>
            <Text style={styles.dropdownArrow}>{categoryDropdownOpen ? '▲' : '▼'}</Text>
          </TouchableOpacity>
          {categoryDropdownOpen && (
            <View style={styles.dropdownMenu}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat.value}
                  style={[
                    styles.dropdownItem,
                    category === cat.value && styles.dropdownItemActive,
                  ]}
                  onPress={() => {
                    setCategory(cat.value);
                    setCategoryDropdownOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.dropdownItemText,
                      category === cat.value && styles.dropdownItemTextActive,
                    ]}
                  >
                    {cat.label}
                  </Text>
                  {category === cat.value && <Text style={{ color: '#1e3a8a', fontWeight: '700' }}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Price + Donate / Free Toggle */}
        <View style={styles.field}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={[styles.label, { marginBottom: 0 }]}>Price (₹)</Text>
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: price === '0' ? '#dcfce7' : '#f1f5f9',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: price === '0' ? '#10b981' : '#cbd5e1',
              }}
              onPress={() => setPrice(price === '0' ? '' : '0')}
            >
              <Text style={{ fontSize: 12, fontWeight: 'bold', color: price === '0' ? '#15803d' : '#475569' }}>
                {price === '0' ? '🎁 Donating for FREE ✓' : '🎁 Donate / Give for Free'}
              </Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={[styles.input, price === '0' && { backgroundColor: '#f0fdf4', color: '#15803d' }]}
            placeholder="e.g. 250 (or tap Donate for Free)"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="numeric"
            value={price}
            onChangeText={setPrice}
            editable={price !== '0'}
          />
        </View>

        {/* Suggested Meetup Location */}
        <View style={styles.field}>
          <Text style={styles.label}>Campus Meetup Spot (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Central Library Gate, Main Canteen, Block A"
            placeholderTextColor={theme.colors.textMuted}
            value={meetupLocation}
            onChangeText={setMeetupLocation}
          />
        </View>

        {/* Description */}
        <View style={styles.field}>
          <Text style={styles.label}>Description & Condition</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Condition, subject coverage, strings, edition..."
            placeholderTextColor={theme.colors.textMuted}
            multiline
            numberOfLines={4}
            value={description}
            onChangeText={setDescription}
          />
        </View>

        <TouchableOpacity
          style={[styles.publishButton, (loading || uploading) && styles.publishButtonDisabled]}
          onPress={handleCreate}
          disabled={loading || uploading}
        >
          {loading || uploading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#ffffff" />
              <Text style={[styles.publishButtonText, { marginLeft: 8 }]}>
                {uploading ? 'Processing photos...' : 'Publishing...'}
              </Text>
            </View>
          ) : (
            <Text style={styles.publishButtonText}>Publish to Campus</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 58,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceBorder,
  },
  headerTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 17,
    color: theme.colors.textPrimary,
  },
  cancelText: {
    fontFamily: theme.fonts.bodyMedium,
    color: theme.colors.textSecondary,
    fontSize: 14,
    width: 48,
  },
  content: { padding: 20 },
  field: { marginBottom: 18 },
  label: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  input: {
    fontFamily: theme.fonts.body,
    backgroundColor: theme.colors.surface,
    color: theme.colors.textPrimary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: theme.colors.surfaceBorder,
  },
  textArea: { height: 90, textAlignVertical: 'top' },
  imageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  imageThumbContainer: { position: 'relative' },
  imageThumb: { width: 90, height: 90, borderRadius: 12, resizeMode: 'cover' },
  removeImageBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#ef4444',
    borderRadius: 10,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeImageText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  addImageBox: {
    width: 90,
    height: 90,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#1e3a8a',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eff6ff',
  },
  addImageIcon: { fontSize: 24 },
  addImageText: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 11,
    color: '#1e3a8a',
    marginTop: 4,
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: theme.colors.surfaceBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  dropdownBtnText: {
    fontSize: 15,
    fontFamily: theme.fonts.bodyBold,
    color: theme.colors.textPrimary,
  },
  dropdownArrow: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  dropdownMenu: {
    marginTop: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: theme.colors.surfaceBorder,
    borderRadius: 12,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemActive: {
    backgroundColor: '#eff6ff',
  },
  dropdownItemText: {
    fontSize: 14,
    fontFamily: theme.fonts.body,
    color: theme.colors.textPrimary,
  },
  dropdownItemTextActive: {
    fontFamily: theme.fonts.bodyBold,
    color: '#1e3a8a',
  },
  publishButton: {
    backgroundColor: '#1e3a8a',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  publishButtonDisabled: { opacity: 0.7 },
  publishButtonText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 15,
  },
  loadingRow: { flexDirection: 'row', alignItems: 'center' },
});
