import Skeleton from '../components/Skeleton'

import { useEffect, useState } from 'react'
import API from '../api/axios'
import './MovementHistory.css'

function MovementHistory() {
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [passFilter, setPassFilter] = useState('ALL')

  const fetchMovementHistory = async () => {
    try {
      setLoading(true)
      setError('')

      const token = localStorage.getItem('token')

      const response = await API.get('/gate/history', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      const data = response.data

      setMovements(
        data.history || data.movements || data.gateHistory || []
      )
    } catch (err) {
      console.error('Movement History Error:', err)

      setError(
        err.response?.data?.message ||
        'Unable to load movement history'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchMovementHistory()
  }, [])

  const filteredMovements = movements.filter((item) => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      item.name?.toLowerCase().includes(searchText) ||
      item.register_number?.toLowerCase().includes(searchText)

    const matchesMovement =
      filter === 'ALL' || item.movement_type === filter

    const matchesPass =
      passFilter === 'ALL' ||
      (item.pass_type || 'MANUAL') === passFilter

    return matchesSearch && matchesMovement && matchesPass
  })

  const formatDate = (date) => {
    if (!date) return 'N/A'

    return new Date(date).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    })
  }

  const getPassId = (item) => {
    return item.outpass_id || item.leave_id || 'N/A'
  }

  return (
    <section className="history-content-card">

      <div className="history-heading">
        <div>
          <h2>Movement History</h2>
          <p>View and track all recorded student gate movements.</p>
        </div>

        <button
          type="button"
          className="history-refresh-button"
          onClick={fetchMovementHistory}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </div>

      <section className="history-summary">
        <div className="history-summary-card">
          <span>Total Movements</span>
          <h2>{movements.length}</h2>
        </div>

        <div className="history-summary-card">
          <span>Total IN</span>
          <h2>
            {movements.filter(item => item.movement_type === 'IN').length}
          </h2>
        </div>

        <div className="history-summary-card">
          <span>Total OUT</span>
          <h2>
            {movements.filter(item => item.movement_type === 'OUT').length}
          </h2>
        </div>
      </section>

      <div className="history-heading">
        <div>
          <h2>Gate Movement Records</h2>
          <p>Search students and filter gate movements.</p>
        </div>
      </div>

      <div className="history-controls">
        <input
          type="text"
          placeholder="Search by student name or register number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="ALL">All Movements</option>
          <option value="IN">IN Movements</option>
          <option value="OUT">OUT Movements</option>
        </select>

        <select
          value={passFilter}
          onChange={(e) => setPassFilter(e.target.value)}
        >
          <option value="ALL">All Pass Types</option>
          <option value="OUTPASS">Outpass</option>
          <option value="LEAVE">Leave</option>
          <option value="MANUAL">Manual</option>
        </select>
      </div>

      {error && (
        <div className="history-error">{error}</div>
      )}

      {loading ? (
        <Skeleton label="Loading movement history..." />
      ) : filteredMovements.length === 0 ? (
        <div className="history-empty">
          No movement records found.
        </div>
      ) : (
        <div className="history-table-wrapper">
          <table className="history-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Register Number</th>
                <th>Movement</th>
                <th>Pass Type</th>
                <th>Pass ID</th>
                <th>Pass Details</th>
                <th>Recorded At</th>
              </tr>
            </thead>

            <tbody>
              {filteredMovements.map((item) => (
                <tr key={item.id}>
                  <td className="history-student-name">
                    {item.name || 'N/A'}
                  </td>

                  <td>{item.register_number || 'N/A'}</td>

                  <td>
                    <span className={
                      item.movement_type === 'IN'
                        ? 'history-status history-in'
                        : 'history-status history-out'
                    }>
                      {item.movement_type}
                    </span>
                  </td>

                  <td>{item.pass_type || 'MANUAL'}</td>
                  <td>{getPassId(item)}</td>
                  <td>{item.pass_details || 'N/A'}</td>
                  <td>{formatDate(item.movement_time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </section>
  )
}

export default MovementHistory
