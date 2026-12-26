// 库行为回归夹具：受控 props 外部重置、disabled、testID 唯一、长标签自适应。
import { mount, signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import { GlassButton, GlassButtonGroup, GlassSwitch, GlassTabs } from "nsh-glass";

const TAB_OPTS = ["日", "周", "月"];

function LibraryFixture() {
  const tab = signal(1);
  const night = signal(true);
  const acted = signal(0);
  return (
    <View style={{ padding: 24, gap: 16, backgroundColor: "#f4f4f2" }}>
      <Text testID="tab-state">当前分段：{TAB_OPTS[tab()]}</Text>
      <GlassTabs testID="tabs" options={TAB_OPTS} value={tab()} onChange={(i) => tab.set(i)} />
      <Button accessibilityLabel="外部重置分段到日" onPress={() => tab.set(0)}>外部重置分段到日</Button>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button accessibilityLabel="外部重置分段到周" onPress={() => tab.set(1)}>外部重置分段到周</Button>
      </View>

      <Text testID="switch-state">开关状态：{night() ? "开" : "关"}</Text>
      <GlassSwitch testID="switch" label={"夜间模式 · " + (night() ? "开" : "关")} on={night()} onChange={(v) => night.set(v)} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button accessibilityLabel="外部设置开关关" onPress={() => night.set(false)}>外部设置开关关</Button>
        <Button accessibilityLabel="外部设置开关开" onPress={() => night.set(true)}>外部设置开关开</Button>
      </View>

      <GlassSwitch label="禁用开关" on={false} disabled onChange={() => acted.update((n) => n + 1)} />
      <GlassTabs options={["A", "B"]} value={0} disabled onChange={() => acted.update((n) => n + 1)} />
      <Text testID="acted">禁用回调计数：{acted()}</Text>

      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <GlassButton testID="btn" label="确认" onPress={() => acted.update((n) => n + 1)} />
        <GlassButton testID="btn-disabled" label="禁用按钮" disabled onPress={() => acted.update((n) => n + 1)} />
        <GlassButton testID="long-btn" label="这是一段很长的操作说明文案，用来验证按钮宽度自适应且不裁切" tone="ghost" onPress={() => acted.update((n) => n + 1)} />
      </View>
      <GlassButtonGroup
        items={[
          { label: "可用动作", onPress: () => acted.update((n) => n + 1) },
          { label: "禁用动作", disabled: true, onPress: () => acted.update((n) => n + 1) },
        ]}
      />
    </View>
  );
}

mount(() => <LibraryFixture />);
