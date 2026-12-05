import { lazy } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppShell } from './AppShell'
import { AuthedRoot } from './AuthedRoot'
import { HomePage } from '../pages/HomePage'
import { RequireAuth, PublicOnly } from '../features/auth/guards'
import { LoginPage } from '../features/auth/LoginPage'
import { SignupPage } from '../features/auth/SignupPage'

// Screens below are downloaded only when first opened (smaller, faster first load).
// Home and the login screens stay in the main file so the app opens instantly.
const page = <T extends Record<string, unknown>>(load: () => Promise<T>, name: keyof T) =>
  lazy(() => load().then((m) => ({ default: m[name] as React.ComponentType })))

const ForgotPasswordPage = page(() => import('../features/auth/ForgotPasswordPage'), 'ForgotPasswordPage')
const ResetPasswordPage = page(() => import('../features/auth/ResetPasswordPage'), 'ResetPasswordPage')
const ProfilePage = page(() => import('../features/profile/ProfilePage'), 'ProfilePage')
const EditProfilePage = page(() => import('../features/profile/EditProfilePage'), 'EditProfilePage')
const UserProfilePage = page(() => import('../features/profile/UserProfilePage'), 'UserProfilePage')
const FriendsPage = page(() => import('../features/friends/FriendsPage'), 'FriendsPage')
const ChatListPage = page(() => import('../features/chat/ChatListPage'), 'ChatListPage')
const NewChatPage = page(() => import('../features/chat/NewChatPage'), 'NewChatPage')
const ChatRoomPage = page(() => import('../features/chat/ChatRoomPage'), 'ChatRoomPage')
const GroupsPage = page(() => import('../features/groups/GroupsPage'), 'GroupsPage')
const NewGroupPage = page(() => import('../features/groups/NewGroupPage'), 'NewGroupPage')
const GroupDetailPage = page(() => import('../features/groups/GroupDetailPage'), 'GroupDetailPage')
const AddMembersPage = page(() => import('../features/groups/AddMembersPage'), 'AddMembersPage')
const ExpenseFormPage = page(() => import('../features/expenses/ExpenseFormPage'), 'ExpenseFormPage')
const ExpenseDetailPage = page(() => import('../features/expenses/ExpenseDetailPage'), 'ExpenseDetailPage')
const ActivityPage = page(() => import('../pages/ActivityPage'), 'ActivityPage')
const FriendBalancePage = page(() => import('../features/debts/FriendBalancePage'), 'FriendBalancePage')
const LoanFormPage = page(() => import('../features/debts/LoanFormPage'), 'LoanFormPage')
const PaymentPage = page(() => import('../features/debts/PaymentPage'), 'PaymentPage')
const SettleUpPage = page(() => import('../features/debts/SettleUpPage'), 'SettleUpPage')
const PersonalExpensePage = page(() => import('../features/personal/PersonalExpensePage'), 'PersonalExpensePage')
const NotificationsPage = page(() => import('../features/settings/NotificationsPage'), 'NotificationsPage')
const ChangePasswordPage = page(() => import('../features/settings/ChangePasswordPage'), 'ChangePasswordPage')
const LanguagePage = page(() => import('../features/settings/LanguagePage'), 'LanguagePage')
const CurrencyPage = page(() => import('../features/settings/CurrencyPage'), 'CurrencyPage')
const DeleteAccountPage = page(() => import('../features/settings/DeleteAccountPage'), 'DeleteAccountPage')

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
              { path: '/users/:id', element: <UserProfilePage /> },
              { path: '/loans/new', element: <LoanFormPage /> },
              { path: '/settle', element: <SettleUpPage /> },
              { path: '/payments/:id', element: <PaymentPage /> },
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
