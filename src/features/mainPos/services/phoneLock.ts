import * as LocalAuthentication from 'expo-local-authentication'

/** Whether this phone has Face ID, a fingerprint or a passcode to ask for. */
export async function hasPhoneLock(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE
  } catch {
    return false
  }
}

/** Asks for the phone's own lock: Face ID or fingerprint, else its passcode. True once it is accepted. */
export async function askPhoneLock({ message, cancelLabel }: { message: string; cancelLabel: string }): Promise<boolean> {
  try {
    return (await LocalAuthentication.authenticateAsync({ promptMessage: message, cancelLabel })).success
  } catch {
    return false
  }
}
