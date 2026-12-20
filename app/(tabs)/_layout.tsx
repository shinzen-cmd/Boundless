import React from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Platform, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Heart,
  MessageSquare,
  BookOpen,
  Settings,
  Gamepad2,
} from 'lucide-react-native';
import { THEME } from '../../constants/theme';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'ios' ? 20 : 10);
  const tabHeight = 56 + bottomPadding;

  const renderTabIcon = (Icon: any, color: any, focused: boolean) => (
    <View style={styles.iconSlot}>
      <View
        style={[
          styles.activeBar,
          { backgroundColor: focused ? THEME.colors.brand : 'transparent' },
        ]}
      />
      <Icon size={20} color={color} strokeWidth={focused ? 2.15 : 1.7} />
    </View>
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: THEME.colors.bg },
        tabBarActiveTintColor: THEME.colors.brand,
        tabBarInactiveTintColor: THEME.colors.inkMuted,
        tabBarStyle: {
          backgroundColor: THEME.colors.surface,
          borderTopWidth: 1,
          borderTopColor: THEME.colors.border,
          height: tabHeight,
          paddingBottom: bottomPadding,
          paddingTop: 4,
          elevation: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
          letterSpacing: 0.1,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => renderTabIcon(Heart, color, focused),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarIcon: ({ color, focused }) =>
            renderTabIcon(MessageSquare, color, focused),
        }}
      />
      <Tabs.Screen
        name="games"
        options={{
          title: 'Play',
          tabBarIcon: ({ color, focused }) =>
            renderTabIcon(Gamepad2, color, focused),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/play' as any);
          },
        }}
      />
      <Tabs.Screen
        name="memories"
        options={{
          title: 'Memories',
          tabBarIcon: ({ color, focused }) =>
            renderTabIcon(BookOpen, color, focused),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, focused }) =>
            renderTabIcon(Settings, color, focused),
        }}
      />
      <Tabs.Screen
        name="lovejar"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
  },
  activeBar: {
    width: 20,
    height: 2,
    borderRadius: 1,
    marginBottom: 4,
  },
});
