import { Tabs } from "expo-router/js-tabs";
import { TabBar } from "../../lib/TabBar";

/** Piloter, Fichiers and Commandes are pages of the PC's interface (index); Partager is the phone's own page. */
export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="share" />
      <Tabs.Screen name="notifications" />
    </Tabs>
  );
}
