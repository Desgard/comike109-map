// 首页标题行右侧的两个下拉:日期、大分类。点击后在按钮下方弹出像素风选项框,当前项打勾。
import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { DAYS } from '../lib/model';
import { useI18n } from '../state/lang';
import { size, theme } from '../theme';
import { Icon, type IconName, PixelBox, Txt } from './pixel';

interface Option<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

function Dropdown<T extends string>(props: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  label: string;
  children: React.ReactNode;
}) {
  const anchor = useRef<React.ComponentRef<typeof View>>(null);
  const screen = useWindowDimensions();
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const open = () => anchor.current?.measureInWindow((x, y, w, h) => setAt({ top: y + h + 4, right: Math.max(8, screen.width - x - w) }));
  const close = () => setAt(null);
  return (
    <>
      <Pressable ref={anchor} collapsable={false} accessibilityRole="button" accessibilityLabel={props.label} accessibilityState={{ expanded: !!at }} hitSlop={3} onPress={open}>
        {props.children}
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']} onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
        {at ? (
          <PixelBox shadow style={[styles.menu, at, { maxWidth: screen.width - 16 }]} contentStyle={{ paddingVertical: 2 }}>
            {props.options.map((o) => {
              const active = o.value === props.value;
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    close();
                    if (!active) props.onChange(o.value);
                  }}
                  style={({ pressed }) => [styles.item, (active || pressed) && { backgroundColor: theme.sunken }]}
                >
                  {o.icon ? <Icon name={o.icon} size={20} /> : null}
                  <Txt style={styles.itemLabel}>{o.label}</Txt>
                  <View style={styles.check}>{active ? <Icon name="check" size={18} color={theme.accent} /> : null}</View>
                </Pressable>
              );
            })}
          </PixelBox>
        ) : null}
      </Modal>
    </>
  );
}

/** 标题行里两个入口共用的按钮:上面图标,下面一行文字 */
function HeaderButton({ icon, text, narrow }: { icon: IconName; text: string; narrow: boolean }) {
  return (
    <PixelBox color={theme.pink} shadow contentStyle={[styles.button, narrow && styles.buttonNarrow]}>
      <Icon name={icon} size={22} />
      <Txt numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.buttonText}>{text}</Txt>
    </PixelBox>
  );
}

export function DayMenu({ day, all, narrow, onChange }: { day: string; all: boolean; narrow: boolean; onChange: (d: string) => void }) {
  const { t } = useI18n();
  const options: Option<string>[] = [...(all ? [{ value: '', label: t.allDays }] : []), ...DAYS.map((d) => ({ value: d as string, label: `12/${d} ${t.weekday[d]}` }))];
  const current = options.find((o) => o.value === day)?.label ?? t.allDays;
  return (
    <Dropdown value={day} options={options} onChange={onChange} label={current}>
      <HeaderButton icon="calendar" text={current} narrow={narrow} />
    </Dropdown>
  );
}

/** 大分类入口:图标 + 当前分类短名 */
export function CategoryMenu<T extends string>({ value, options, narrow, onChange }: { value: T; options: Required<Option<T>>[]; narrow: boolean; onChange: (v: T) => void }) {
  const current = options.find((o) => o.value === value)!;
  return (
    <Dropdown value={value} options={options} onChange={onChange} label={current.label}>
      <HeaderButton icon={current.icon} text={current.label} narrow={narrow} />
    </Dropdown>
  );
}

const styles = StyleSheet.create({
  menu: { position: 'absolute', minWidth: 164 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingLeft: 12, paddingRight: 8 },
  itemLabel: { flexGrow: 1, flexShrink: 1 },
  check: { width: 20, alignItems: 'center' },
  button: { width: 72, height: 48, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 3 },
  buttonNarrow: { width: 62 },
  buttonText: { fontSize: size.small, alignSelf: 'stretch', textAlign: 'center' },
});
