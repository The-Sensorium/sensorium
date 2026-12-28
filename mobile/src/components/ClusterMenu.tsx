import { useState, type ComponentType } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'
import { router, usePathname, type Href } from 'expo-router'
import { CalendarDotsIcon, HouseIcon, ListIcon, MegaphoneIcon, PaletteIcon, ScalesIcon, UsersIcon } from 'phosphor-react-native'
import { radii, shadowShape } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { ChatIcon } from './ChatIcon'
import { GearIcon } from './GearIcon'

export type ClusterSection = 'room' | 'appearance' | 'members' | 'signals' | 'votes' | 'meetups' | 'settings'

const SECTIONS: { key: ClusterSection; label: string; icon: ComponentType<{ size: number; color: string }>; href: (clusterId: string) => Href }[] = [
  { key: 'room', label: 'Room', icon: ChatIcon, href: (id) => ({ pathname: '/cluster/[clusterId]/room', params: { clusterId: id } }) },
  { key: 'appearance', label: 'Appearance', icon: PaletteIcon, href: (id) => ({ pathname: '/cluster/[clusterId]/appearance', params: { clusterId: id } }) },
  { key: 'members', label: 'Members', icon: UsersIcon, href: (id) => ({ pathname: '/cluster/[clusterId]/members', params: { clusterId: id } }) },
  { key: 'meetups', label: 'Meetups', icon: CalendarDotsIcon, href: (id) => ({ pathname: '/cluster/[clusterId]/meetups', params: { clusterId: id } }) },
  { key: 'signals', label: 'Signals', icon: MegaphoneIcon, href: (id) => ({ pathname: '/cluster/[clusterId]/signals', params: { clusterId: id } }) },
  { key: 'votes', label: 'Governance', icon: ScalesIcon, href: (id) => ({ pathname: '/cluster/[clusterId]/votes', params: { clusterId: id } }) },
  { key: 'settings', label: 'Settings', icon: GearIcon, href: (id) => ({ pathname: '/cluster/[clusterId]/settings', params: { clusterId: id } }) },
]

export function ClusterSectionHeader({
  title,
  clusterId,
  section,
}: {
  title: string
  clusterId: string
  section: ClusterSection
}) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface }}>{title}</Text>
      <ClusterMenu clusterId={clusterId} active={section} />
    </View>
  )
}

export function ClusterMenu({ clusterId, active }: { clusterId: string; active: ClusterSection }) {
  const t = useTheme()
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  return (
    <>
      <Pressable
        accessibilityLabel="Cluster sections"
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
      >
        <ListIcon size={20} color={t.onSurfaceVariant} />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="none"
        onRequestClose={() => setOpen(false)}
        presentationStyle="overFullScreen"
        statusBarTranslucent
        accessibilityViewIsModal
      >
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1 }}>
          <View
            accessibilityLabel="Cluster sections"
            style={{
              position: 'absolute',
              top: 64,
              end: 16,
              width: 208,
              backgroundColor: t.surfaceRaised,
              borderWidth: 1,
              // The raised fill, border and shadow set the menu apart from
              // the room (matches MemberCardMenu).
              borderColor: t.outlineVariant,
              borderRadius: radii.xl,
              padding: 8,
              gap: 2,
              ...shadowShape,
              shadowColor: t.shadowColor,
            }}
          >
            {SECTIONS.map((s) => {
              const isActive = s.key === active
              const Icon = s.icon
              return (
                <Pressable
                  key={s.key}
                  // Close the menu before navigating. navigate rather than
                  // push: sections are stack screens now, and hopping between
                  // them should reuse an already-open section instead of
                  // stacking room -> members -> signals -> votes. Tapping the
                  // active section closes the menu, or returns to the section
                  // from one of its detail pages.
                  onPress={() => {
                    setOpen(false)
                    if (!isActive) router.navigate(s.href(clusterId))
                    else if (pathname !== `/cluster/${clusterId}/${s.key}`) router.dismissTo(s.href(clusterId))
                  }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      borderRadius: radii.md,
                      paddingHorizontal: 12,
                      paddingVertical: 12,
                      minHeight: 48,
                      backgroundColor: isActive ? t.surfaceContainer : 'transparent',
                    }}
                  >
                    <Icon size={16} color={isActive ? t.primary : t.onSurface} />
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: isActive ? '600' : '400',
                        color: isActive ? t.primary : t.onSurface,
                      }}
                    >
                      {s.label}
                    </Text>
                  </Pressable>
              )
            })}
            <View style={{ height: 1, backgroundColor: t.outlineVariant, marginVertical: 4, marginHorizontal: 12 }} />
            <Pressable
              accessibilityRole="button"
              // Sections stack above the room, so Back can take several taps;
              // this closes all of the cluster's screens at once.
              onPress={() => {
                setOpen(false)
                router.dismissTo('/home')
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                borderRadius: radii.md,
                paddingHorizontal: 12,
                paddingVertical: 12,
                minHeight: 48,
              }}
            >
              <HouseIcon size={16} color={t.onSurface} />
              <Text style={{ fontSize: 14, fontWeight: '400', color: t.onSurface }}>Back to Home</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  )
}
