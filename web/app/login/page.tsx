import LoginForm from '@/components/login-form'
export const dynamic='force-dynamic'
export default function LoginPage(){return <LoginForm recoveryEnabled={process.env.PASSWORD_RECOVERY_ENABLED==='true'}/>}
