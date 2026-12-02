import { Pressable, Text, View } from 'react-native'
import { ArrowLeftIcon } from 'phosphor-react-native'
import * as Linking from 'expo-linking'
import { useTheme } from '../src/lib/use-theme'
import { Card, Screen } from '../src/components/ui'
import { useClusterBack } from '../src/lib/use-cluster-back'
import { PRIVACY_DOCUMENT } from '../src/legal/content'

export default function PrivacyPolicyScreen() {
  const t = useTheme()
  const goBack = useClusterBack('/settings')
  return (
    <Screen>
      <Pressable
        onPress={goBack}
        accessibilityRole="button"
        accessibilityLabel="Back to settings"
        hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12, minHeight: 44 }}
      >
        <ArrowLeftIcon size={16} color={t.primary} weight="bold" />
        <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
          Back to settings
        </Text>
      </Pressable>
      <Text style={{ fontSize: 24, lineHeight: 30, fontWeight: '600', color: t.onSurface }}>{PRIVACY_DOCUMENT.title}</Text>
      <Text style={{ marginTop: 4, fontSize: 14, color: t.onSurfaceVariant, marginBottom: 16 }}>
        Last updated {PRIVACY_DOCUMENT.updated}
      </Text>
      <Text style={{ fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant, marginBottom: 16 }}>
        {PRIVACY_DOCUMENT.intro}
      </Text>
      {PRIVACY_DOCUMENT.sections.map((s) => (
        <Card key={s.title}>
          <View style={{ marginBottom: 4 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.onSurface }}>{s.title}</Text>
            {s.blocks.map((b, i) => {
              if (b.kind === 'p') {
                return (
                  <Text key={i} style={{ marginTop: 8, fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant }}>
                    {b.text}
                  </Text>
                )
              }
              if (b.kind === 'bullets') {
                return (
                  <View key={i} style={{ marginTop: 8, gap: 4 }}>
                    {b.items.map((item, itemIndex) => (
                      <View key={itemIndex} style={{ flexDirection: 'row', gap: 8 }}>
                        <Text style={{ fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant }}>•</Text>
                        <Text style={{ flex: 1, fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant }}>
                          {item}
                        </Text>
                      </View>
                    ))}
                  </View>
                )
              }
              if (b.kind === 'table') {
                return (
                  <View key={i} style={{ marginTop: 8, gap: 10 }}>
                    {b.rows.map((row, rowIndex) => (
                      <View
                        key={rowIndex}
                        style={{
                          borderTopWidth: rowIndex === 0 ? 0 : 1,
                          borderTopColor: t.outlineVariant,
                          paddingTop: rowIndex === 0 ? 0 : 10,
                          gap: 2,
                        }}
                      >
                        {row.map((cell, cellIndex) => (
                          <Text key={cellIndex} style={{ fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant }}>
                            <Text style={{ fontWeight: '600', color: t.onSurface }}>{b.columns[cellIndex]}: </Text>
                            {cell}
                          </Text>
                        ))}
                      </View>
                    ))}
                  </View>
                )
              }
              return (
                <Text key={i} style={{ marginTop: 8, fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant }}>
                  {b.before}
                  <Text
                    style={{ color: t.primary, textDecorationLine: 'underline' }}
                    accessibilityRole="link"
                    accessibilityLabel={`Email ${b.address}`}
                    onPress={() => void Linking.openURL(`mailto:${b.address}`)}
                  >
                    {b.address}
                  </Text>
                  {b.after}
                </Text>
              )
            })}
          </View>
        </Card>
      ))}
      <View style={{ alignItems: 'center', padding: 12 }}>
        <Pressable
          onPress={() => void Linking.openURL('mailto:support@thesensoriumapp.com')}
          accessibilityRole="link"
          accessibilityLabel="Email support@thesensoriumapp.com"
          hitSlop={8}
          style={{ paddingVertical: 12, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>Questions? Email us anytime.</Text>
        </Pressable>
      </View>
    </Screen>
  )
}
