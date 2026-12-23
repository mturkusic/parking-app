import { Tabs } from 'expo-router';
import { tokens as t } from '@/theme/tokens';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: t.color.accent,
        tabBarInactiveTintColor: t.color['text-muted'],
        tabBarLabelStyle: { fontFamily: 'Manrope_700Bold', fontSize: 13 },
        tabBarIconStyle: { display: 'none' },
        tabBarItemStyle: { justifyContent: 'center' },
        tabBarStyle: { minHeight: t.size.tabbar },
        headerTitleStyle: { fontFamily: 'Manrope_800ExtraBold', color: t.color.text },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Karta', tabBarLabel: 'Karta' }} />
      <Tabs.Screen name="sessions" options={{ title: 'Sesije', tabBarLabel: 'Sesije' }} />
      <Tabs.Screen name="vehicles" options={{ title: 'Vozila', tabBarLabel: 'Vozila' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarLabel: 'Profil' }} />
    </Tabs>
  );
}
