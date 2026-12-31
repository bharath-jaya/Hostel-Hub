
import { useNavigate } from 'react-router-dom'
import './LogoutButton.css'

function LogoutButton() {
  const navigate = useNavigate()

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')

    navigate('/login', { replace: true })
  }

  return (
    <button onClick={handleLogout} className="logout-btn">
      Logout
    </button>
  )
}

export default LogoutButton
