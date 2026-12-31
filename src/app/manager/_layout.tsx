import { ShellPages } from '@/features/shell/components/ShellPages'
import { AdminGate } from '@/features/shell/pages/AdminGate'
import { MANAGER_SCREENS } from '@/features/shell/domain/screens'

/** The admin console (same menu as the web), behind its account. */
export default function ManagerLayout() {
  return (
    <AdminGate>
      <ShellPages screens={MANAGER_SCREENS} />
    </AdminGate>
  )
}
