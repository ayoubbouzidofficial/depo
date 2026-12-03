import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppShell } from './AppShell'
import { AuthedRoot } from './AuthedRoot'
import { HomePage } from '../pages/HomePage'
import { RequireAuth, PublicOnly } from '../features/auth/guards'
import { LoginPage } from '../features/auth/LoginPage'
import { SignupPage } from '../features/auth/SignupPage'
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage'
import { ProfilePage } from '../features/profile/ProfilePage'
import { EditProfilePage } from '../features/profile/EditProfilePage'
import { FriendsPage } from '../features/friends/FriendsPage'
import { ChatListPage } from '../features/chat/ChatListPage'
import { NewChatPage } from '../features/chat/NewChatPage'
import { ChatRoomPage } from '../features/chat/ChatRoomPage'
import { GroupsPage } from '../features/groups/GroupsPage'
import { NewGroupPage } from '../features/groups/NewGroupPage'
import { GroupDetailPage } from '../features/groups/GroupDetailPage'
import { AddMembersPage } from '../features/groups/AddMembersPage'
import { ExpenseFormPage } from '../features/expenses/ExpenseFormPage'
import { ExpenseDetailPage } from '../features/expenses/ExpenseDetailPage'
import { ActivityPage } from '../pages/ActivityPage'
import { FriendBalancePage } from '../features/debts/FriendBalancePage'
import { LoanFormPage } from '../features/debts/LoanFormPage'
import { SettleUpPage } from '../features/debts/SettleUpPage'
import { PersonalExpensePage } from '../features/personal/PersonalExpensePage'
import { NotificationsPage } from '../features/settings/NotificationsPage'
import { ChangePasswordPage } from '../features/settings/ChangePasswordPage'
import { LanguagePage } from '../features/settings/LanguagePage'
import { CurrencyPage } from '../features/settings/CurrencyPage'
import { DeleteAccountPage } from '../features/settings/DeleteAccountPage'

export const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AuthedRoot />,
        children: [
          {
            // Screens with the bottom tab bar
            element: <AppShell />,
            children: [
              { path: '/', element: <HomePage /> },
              { path: '/groups', element: <GroupsPage /> },
              { path: '/groups/new', element: <NewGroupPage /> },
              { path: '/groups/:id', element: <GroupDetailPage /> },
              { path: '/groups/:id/add', element: <AddMembersPage /> },
              { path: '/chat', element: <ChatListPage /> },
              { path: '/chat/new', element: <NewChatPage /> },
              { path: '/activity', element: <ActivityPage /> },
              { path: '/expenses/new', element: <ExpenseFormPage /> },
              { path: '/expenses/:id', element: <ExpenseDetailPage /> },
              { path: '/expenses/:id/edit', element: <ExpenseFormPage /> },
              { path: '/personal/new', element: <PersonalExpensePage /> },
              { path: '/personal/:id', element: <PersonalExpensePage /> },
              { path: '/profile', element: <ProfilePage /> },
              { path: '/profile/edit', element: <EditProfilePage /> },
              { path: '/friends', element: <FriendsPage /> },
              { path: '/people/:id', element: <FriendBalancePage /> },
              { path: '/loans/new', element: <LoanFormPage /> },
              { path: '/settle', element: <SettleUpPage /> },
              { path: '/settings/password', element: <ChangePasswordPage /> },
              { path: '/settings/language', element: <LanguagePage /> },
              { path: '/settings/currency', element: <CurrencyPage /> },
              { path: '/settings/delete', element: <DeleteAccountPage /> },
              { path: '/settings/notifications', element: <NotificationsPage /> },
            ],
          },
          // Full-screen chat (no tab bar)
          { path: '/chat/:id', element: <ChatRoomPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
