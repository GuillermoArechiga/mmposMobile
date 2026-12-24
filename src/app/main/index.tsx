import { Redirect } from 'expo-router'
import { FEATURES } from '@/shared/config/features'
import { MainPosApp } from '@/features/mainPos/pages/MainPosApp'

export default function MainPos() {
  return FEATURES.mainPos ? <MainPosApp /> : <Redirect href="/setup" />
}
