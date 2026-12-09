import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { theme } from '../theme';

export type TabType = 'explore' | 'categories' | 'create' | 'saved' | 'profile';

interface BottomNavProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
}

export const BottomNavBar: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
}) => {
  return (
    <View style={styles.container}>
      {/* 1. Explore */}
      <TouchableOpacity
        style={styles.tabItem}
        activeOpacity={0.7}
        onPress={() => onSelectTab('explore')}
      >
        <View style={[styles.iconContainer, currentTab === 'explore' && styles.iconContainerActive]}>
          <Text style={[styles.tabIcon, currentTab === 'explore' && styles.tabIconActive]}>
            🧭
          </Text>
        </View>
        <Text style={[styles.tabLabel, currentTab === 'explore' && styles.tabLabelActive]}>
          Explore
        </Text>
        {currentTab === 'explore' && <View style={styles.activeDot} />}
      </TouchableOpacity>

      {/* 2. Categories */}
      <TouchableOpacity
        style={styles.tabItem}
        activeOpacity={0.7}
        onPress={() => onSelectTab('categories')}
      >
        <View style={[styles.iconContainer, currentTab === 'categories' && styles.iconContainerActive]}>
          <Text style={[styles.tabIcon, currentTab === 'categories' && styles.tabIconActive]}>
            📑
          </Text>
        </View>
        <Text style={[styles.tabLabel, currentTab === 'categories' && styles.tabLabelActive]}>
          Categories
        </Text>
        {currentTab === 'categories' && <View style={styles.activeDot} />}
      </TouchableOpacity>

      {/* 3. Center Elevated + Sell Button with "List Item" */}
      <View style={styles.centerButtonWrapper}>
        <TouchableOpacity
          style={styles.centerFab}
          activeOpacity={0.85}
          onPress={() => onSelectTab('create')}
        >
          <View style={styles.centerFabInner}>
            <Text style={styles.centerFabPlus}>+</Text>
          </View>
        </TouchableOpacity>
        <Text style={styles.centerFabLabel}>List Item</Text>
      </View>

      {/* 4. Saved */}
      <TouchableOpacity
        style={styles.tabItem}
        activeOpacity={0.7}
        onPress={() => onSelectTab('saved')}
      >
        <View style={[styles.iconContainer, currentTab === 'saved' && styles.iconContainerActive]}>
          <Text style={[styles.tabIcon, currentTab === 'saved' && styles.tabIconActive]}>
            🔖
          </Text>
        </View>
        <Text style={[styles.tabLabel, currentTab === 'saved' && styles.tabLabelActive]}>
          Saved
        </Text>
        {currentTab === 'saved' && <View style={styles.activeDot} />}
      </TouchableOpacity>

      {/* 5. Profile */}
      <TouchableOpacity
        style={styles.tabItem}
        activeOpacity={0.7}
        onPress={() => onSelectTab('profile')}
      >
        <View style={[styles.iconContainer, currentTab === 'profile' && styles.iconContainerActive]}>
          <Text style={[styles.tabIcon, currentTab === 'profile' && styles.tabIconActive]}>
            👤
          </Text>
        </View>
        <Text style={[styles.tabLabel, currentTab === 'profile' && styles.tabLabelActive]}>
          Profile
        </Text>
        {currentTab === 'profile' && <View style={styles.activeDot} />}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    height: 72,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    shadowColor: '#0f172a',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    position: 'relative',
  },
  iconContainer: {
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 12,
  },
  iconContainerActive: {
    backgroundColor: '#eff6ff',
  },
  tabIcon: {
    fontSize: 20,
    color: '#64748b',
  },
  tabIconActive: {
    transform: [{ scale: 1.1 }],
  },
  tabLabel: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  tabLabelActive: {
    fontFamily: theme.fonts.bodyBold,
    color: '#0f172a',
  },
  activeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#059669', // teal/green accent
    marginTop: 2,
  },
  centerButtonWrapper: {
    position: 'relative',
    top: -12,
    width: 68,
    alignItems: 'center',
  },
  centerFab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#0f172a', // deep navy
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  centerFabInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerFabPlus: {
    fontSize: 28,
    color: '#ffffff',
    fontWeight: '300',
    lineHeight: 30,
  },
  centerFabLabel: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 10,
    color: '#0f172a',
    marginTop: 3,
  },
});
