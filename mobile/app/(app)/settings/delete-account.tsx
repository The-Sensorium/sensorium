import { router } from 'expo-router'
import { DeleteAccountSheet } from '../../../src/components/DeleteAccountSheet'

function close() {
  if (router.canGoBack()) router.back()
  else router.replace('/settings')
}

/** Transparent route for the delete account confirmation. */
export default function DeleteAccountScreen() {
  return <DeleteAccountSheet onClose={close} />
}
