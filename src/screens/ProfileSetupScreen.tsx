import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Image,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { theme } from '../theme';
import { College } from '../types/database';
import { INDIAN_COLLEGES } from '../constants/indianColleges';

interface CollegeResult {
  id?: string;
  name: string;
  city: string;
  state: string;
}

export const ProfileSetupScreen: React.FC<{
  onComplete: () => void;
}> = ({ onComplete }) => {
  const { user, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [collegeSearch, setCollegeSearch] = useState('');
  const [results, setResults] = useState<CollegeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedCollege, setSelectedCollege] = useState<CollegeResult | null>(null);
  const [loading, setLoading] = useState(false);

  // Search both Supabase DB and comprehensive Indian/Global Universities Directory
  useEffect(() => {
    const query = collegeSearch.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        // 1. Search existing colleges in Supabase
        const { data: dbColleges } = await supabase
          .from('colleges')
          .select('*')
          .ilike('name', `%${query}%`)
          .limit(6);

        const combined: CollegeResult[] = (dbColleges || []).map((c) => ({
          id: c.id,
          name: c.name,
          city: c.city,
          state: c.state,
        }));

        // 2. Search curated Indian Colleges directory (IITs, NITs, IIITs, UP & National Private/State)
        const qLower = query.toLowerCase();
        INDIAN_COLLEGES.filter(
          (c) =>
            c.name.toLowerCase().includes(qLower) ||
            c.city.toLowerCase().includes(qLower) ||
            c.state.toLowerCase().includes(qLower)
        )
          .slice(0, 12)
          .forEach((item) => {
            if (!combined.some((c) => c.name.toLowerCase() === item.name.toLowerCase())) {
              combined.push(item);
            }
          });

        // 3. Query Universities Directory (online fallback)
        try {
          const res = await fetch(
            `http://universities.hipolabs.com/search?country=India&name=${encodeURIComponent(query)}`
          );
          if (res.ok) {
            const apiData = await res.json();
            apiData.slice(0, 10).forEach((item: any) => {
              if (!combined.some((c) => c.name.toLowerCase() === item.name.toLowerCase())) {
                combined.push({
                  name: item.name,
                  city: item['state-province'] || 'India',
                  state: item['state-province'] || 'India',
                });
              }
            });
          }
        } catch {
          // Fallback gracefully to Supabase matches if offline
        }

        setResults(combined);
      } catch (e) {
        console.warn('Search error:', e);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [collegeSearch]);

  // When user selects a college, ensure it exists in Supabase and get its UUID
  const selectAndSaveCollege = async (item: CollegeResult): Promise<string> => {
    if (item.id) return item.id;

    // Check if it already exists
    const { data: existing } = await supabase
      .from('colleges')
      .select('id')
      .eq('name', item.name)
      .maybeSingle();

    if (existing) return existing.id;

    // Insert on the fly
    const { data: inserted, error } = await supabase
      .from('colleges')
      .insert({
        name: item.name,
        city: item.city || 'Campus Area',
        state: item.state || 'State',
      })
      .select('id')
      .single();

    if (error || !inserted) throw error || new Error('Could not register college');
    return inserted.id;
  };

  const handleSave = async () => {
    if (!fullName.trim()) {
      showToast('Please enter your full name', 'error');
      return;
    }

    if (!selectedCollege && !collegeSearch.trim()) {
      showToast('Please enter or select your college', 'error');
      return;
    }

    if (!user) return;

    setLoading(true);
    try {
      const collegeToUse = selectedCollege || {
        name: collegeSearch.trim(),
        city: 'Campus Area',
        state: 'State',
      };

      const collegeId = await selectAndSaveCollege(collegeToUse);

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          college_id: collegeId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) throw error;

      await refreshProfile();
      showToast('Profile completed successfully!', 'success');
      onComplete();
    } catch (err: any) {
      showToast(err.message || 'Failed to save profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image
          source={require('../../assets/peercart-logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.title}>Complete Your Profile</Text>
        <Text style={styles.subtitle}>Connect with peers in your college and nearby</Text>
      </View>

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <View style={styles.field}>
          <Text style={styles.label}>Full Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Rahul Sharma"
            placeholderTextColor={theme.colors.textMuted}
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Phone Number (private)</Text>
          <TextInput
            style={styles.input}
            placeholder="9142850578"
            placeholderTextColor={theme.colors.textMuted}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <Text style={styles.hint}>Never shown publicly. For verification & your safety only.</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Your College / School / University *</Text>
          <TextInput
            style={styles.input}
            placeholder="Type any college (e.g. Bangalore University, IISc, RVCE, AKGEC...)"
            placeholderTextColor={theme.colors.textMuted}
            value={collegeSearch}
            onChangeText={(text) => {
              setCollegeSearch(text);
              if (selectedCollege && selectedCollege.name !== text) {
                setSelectedCollege(null);
              }
            }}
          />

          {searching && (
            <View style={styles.searchingRow}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
              <Text style={styles.searchingText}>Searching colleges across India...</Text>
            </View>
          )}

          {/* Autocomplete / Dropdown list */}
          {collegeSearch.trim().length >= 2 && !selectedCollege && (
            <View style={styles.collegeList}>
              {results.length > 0 ? (
                results.map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.collegeRow}
                    onPress={() => {
                      setSelectedCollege(item);
                      setCollegeSearch(item.name);
                      setResults([]);
                    }}
                  >
                    <Text style={styles.collegeName}>{item.name}</Text>
                    <Text style={styles.collegeCity}>📍 {item.city}</Text>
                  </TouchableOpacity>
                ))
              ) : !searching ? (
                <View style={styles.noMatchContainer}>
                  <Text style={styles.noMatchText}>Can't find exact match?</Text>
                  <TouchableOpacity
                    style={styles.addNewButton}
                    onPress={() => {
                      setSelectedCollege({
                        name: collegeSearch.trim(),
                        city: 'Campus Area',
                        state: 'India',
                      });
                      setResults([]);
                    }}
                  >
                    <Text style={styles.addNewButtonText}>
                      ✓ Use "{collegeSearch.trim()}"
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          )}

          {/* Selected Badge */}
          {selectedCollege && (
            <View style={styles.selectedBadge}>
              <Text style={styles.selectedBadgeText}>
                ✓ Selected: {selectedCollege.name}
              </Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          style={[styles.saveButton, loading && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>Save & Enter peerCart</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 20,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceBorder,
  },
  logo: { width: 64, height: 64, marginBottom: 10 },
  title: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
    color: theme.colors.textPrimary,
  },
  subtitle: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
  form: { padding: 24 },
  field: { marginBottom: 20 },
  label: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  hint: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 4,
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
  searchingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  searchingText: {
    marginLeft: 8,
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  collegeList: {
    marginTop: 6,
    backgroundColor: theme.colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.surfaceBorder,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 3,
    maxHeight: 250,
  },
  collegeRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceBorder,
  },
  collegeName: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 14,
    color: theme.colors.textPrimary,
  },
  collegeCity: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  noMatchContainer: { padding: 16, alignItems: 'flex-start' },
  noMatchText: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: 10,
  },
  addNewButton: {
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addNewButtonText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: theme.colors.primary,
  },
  selectedBadge: {
    marginTop: 10,
    backgroundColor: theme.colors.secondaryLight,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  selectedBadgeText: {
    fontFamily: theme.fonts.bodyBold,
    color: theme.colors.secondary,
    fontSize: 13,
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  saveButtonDisabled: { opacity: 0.7 },
  saveButtonText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 15,
  },
});
