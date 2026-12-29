import { MainPage } from '@/features/mainPos/components/MainPage'
import { MainUserForm } from '@/features/mainPos/components/MainUserForm'
import { UsersPage } from '@/features/user/pages/UsersPage'

export default function Route() {
  return (
    <MainPage screen="users">
      <UsersPage form={(props) => <MainUserForm {...props} />} />
    </MainPage>
  )
}
