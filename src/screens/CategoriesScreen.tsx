import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { ListingCategory } from '../types/database';
import { theme } from '../theme';

interface CategoryCard {
  id: ListingCategory;
  title: string;
  emoji: string;
  desc: string;
  countLabel: string;
}

const CATEGORIES: CategoryCard[] = [
  {
    id: 'notes',
    title: 'Study Notes & PDFs',
    emoji: '📝',
    desc: 'Handwritten semester notes, toppers guides & formula sheets',
    countLabel: 'High demand',
  },
  {
    id: 'books',
    title: 'Textbooks & Reference',
    emoji: '📚',
    desc: 'B.S. Grewal, standard core books, and semester syllabi',
    countLabel: 'Campus favorite',
  },
  {
    id: 'electronics',
    title: 'Calculators & Gadgets',
    emoji: '💻',
    desc: 'Casio FX-991EX, monitor stands, keyboards & cables',
    countLabel: 'Tech essentials',
  },
  {
    id: 'stationery',
    title: 'Drafting & Lab Gear',
    emoji: '✏️',
    desc: 'Drafters, lab coats, dissection boxes & geometry kits',
    countLabel: 'Semester essentials',
  },
  {
    id: 'hostel_gear',
    title: 'Hostel & Dorm Items',
    emoji: '🛏️',
    desc: 'Study lamps, hangers, kettles, gym cycles & organizers',
    countLabel: 'Dorm life',
  },
  {
    id: 'cycles',
    title: 'Cycles & Sports',
    emoji: '🚲',
    desc: 'Bicycles, badminton rackets, cricket & gym gear',
    countLabel: 'Campus ride',
  },
  {
    id: 'fashion',
    title: 'Fashion & Accessories',
    emoji: '👕',
    desc: 'Hoodies, college merch, watches & backpacks',
    countLabel: 'Trending',
  },
  {
    id: 'instruments',
    title: 'Instruments & Art',
    emoji: '🎸',
    desc: 'Guitars, keyboards, sketching & art supplies',
    countLabel: 'Creative',
  },
  {
    id: 'mobile_electronics',
    title: 'Mobile & Electronics',
    emoji: '📱',
    desc: 'Phones, chargers, earphones, power banks',
    countLabel: 'Tech',
  },
  {
    id: 'furniture_appliances',
    title: 'Furniture & Appliances',
    emoji: '🪑',
    desc: 'Chairs, tables, fans, induction cookers',
    countLabel: 'Room setup',
  },
  {
    id: 'clothing_footwear',
    title: 'Clothing & Footwear',
    emoji: '👟',
    desc: 'Shoes, jackets, jeans, bags',
    countLabel: 'Apparel',
  },
  {
    id: 'daily_essentials',
    title: 'Daily Essentials',
    emoji: '🧴',
    desc: 'Bottles, lunch boxes, toiletries, stationery',
    countLabel: 'Everyday',
  },
  {
    id: 'other',
    title: 'Instruments & More',
    emoji: '📦',
    desc: 'Acoustic guitars, bags, board games & campus hobbies',
    countLabel: 'Campus gear',
  },
];

export const CategoriesScreen: React.FC<{
  onSelectCategory: (category: ListingCategory) => void;
}> = ({ onSelectCategory }) => {
  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.brandTitle}>PeerCart</Text>
        <Text style={styles.subTitle}>Explore by Campus Category</Text>
      </View>

      <FlatList
        data={CATEGORIES}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.8}
            onPress={() => onSelectCategory(item.id)}
          >
            <View style={styles.iconCircle}>
              <Text style={styles.iconEmoji}>{item.emoji}</Text>
            </View>

            <View style={styles.textWrap}>
              <View style={styles.titleRow}>
                <Text style={styles.categoryTitle}>{item.title}</Text>
                <View style={styles.pill}>
                  <Text style={styles.pillText}>{item.countLabel}</Text>
                </View>
              </View>
              <Text style={styles.categoryDesc}>{item.desc}</Text>
            </View>

            <Text style={styles.arrowIcon}>→</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  header: {
    paddingTop: 58,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  brandTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
    color: '#1e3a8a',
  },
  subTitle: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  listContent: { padding: 16, paddingBottom: 40 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  iconEmoji: { fontSize: 26 },
  textWrap: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  categoryTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: '#0f172a',
  },
  pill: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pillText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 10,
    color: '#1e3a8a',
  },
  categoryDesc: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#64748b',
    lineHeight: 16,
  },
  arrowIcon: {
    fontSize: 18,
    color: '#94a3b8',
    marginLeft: 8,
  },
});
