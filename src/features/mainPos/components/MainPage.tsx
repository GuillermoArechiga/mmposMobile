import type { ReactNode } from 'react'
import { Redirect } from 'expo-router'
import { useStaffSession } from '@/shared/lan/staffSession'
import { mayOpen, type MainScreen } from '../domain/mainMenu'

/** One page of the main, for whoever may open it: after a lock the next person can come back to someone else's page. */
export function MainPage({ screen, children }: { screen: MainScreen; children: ReactNode }) {
  const staff = useStaffSession((s) => s.user)
  if (!mayOpen(staff, screen)) return <Redirect href="/main" />
  return <>{children}</>
}
