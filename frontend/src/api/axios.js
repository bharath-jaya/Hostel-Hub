import axios from 'axios'

const API = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000/api' : '')),
  headers: {
    'Content-Type': 'application/json'
  }
})

// Redirect immediately if backend enforces mandatory password change
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'PASSWORD_CHANGE_REQUIRED'
    ) {
      try {
        const storedUser = JSON.parse(localStorage.getItem('user') || 'null')
        if (storedUser) {
          localStorage.setItem(
            'user',
            JSON.stringify({ ...storedUser, mustChangePassword: true })
          )
        }
      } catch {
        // Ignore malformed localStorage entries
      }

      if (window.location.pathname !== '/change-password') {
        window.location.replace('/change-password')
      }
    }

    return Promise.reject(error)
  }
)

export default API
