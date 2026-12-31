import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import confirmDialog from '../lib/confirmDialog'
import { Check as ICheck, X as IX } from 'lucide-react'

import { useEffect, useState, useRef } from 'react'
import API from '../api/axios'
import './WardenLeaves.css'

function WardenLeaves() {
  const token = localStorage.getItem('token')

  const [requests, setRequests] = useState([])
  const [history, setHistory] = useState([])
  const [activeTab, setActiveTab] = useState('PENDING')
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [notification, setNotification] = useState(null)

  const notificationTimer = useRef(null)

  // CUSTOM NOTIFICATION
  const showNotification = (type, text) => {
    if (notificationTimer.current) {
      clearTimeout(notificationTimer.current)
    }

    setNotification({ type, text })

    notificationTimer.current = setTimeout(() => {
      setNotification(null)
      notificationTimer.current = null
    }, 3500)
  }

  // CLEANUP TIMER
  useEffect(() => {
    return () => {
      if (notificationTimer.current) {
        clearTimeout(notificationTimer.current)
      }
    }
  }, [])

  // FETCH LEAVE DATA
  const fetchLeaves = async () => {
    try {
      setLoading(true)
      setError('')

      const headers = {
        Authorization: `Bearer ${token}`
      }

      const [pendingResponse, historyResponse] = await Promise.all([
        API.get('/leave/pending', { headers }),
        API.get('/leave/warden/history', { headers })
      ])

      setRequests(pendingResponse.data.pending_leaves || [])
      setHistory(historyResponse.data.leave_history || [])

    } catch (err) {
      console.error('Leave Fetch Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        'Unable to fetch leave requests'

      setError(errorMessage)
      showNotification('error', errorMessage)

    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLeaves()
  }, [])

  // APPROVE OR REJECT LEAVE
  const handleDecision = async (id, status) => {
    const action = status === 'APPROVED' ? 'approve' : 'reject'

    const confirmed = await confirmDialog(
      `Are you sure you want to ${action} this leave request?`, status === 'APPROVED' ? 'Approve leave' : 'Reject leave')

    if (!confirmed) return

    try {
      setProcessingId(id)
      setMessage('')
      setError('')

      const response = await API.patch(
        `/leave/decision/${id}`,
        { status },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      const successMessage =
        response.data.message ||
        `Leave request ${action}d successfully`

      setMessage(successMessage)
      showNotification('success', successMessage)

      await fetchLeaves()

    } catch (err) {
      console.error('Leave Decision Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        `Unable to ${action} leave request`

      setError(errorMessage)
      showNotification('error', errorMessage)

    } finally {
      setProcessingId(null)
    }
  }

  // DISPLAY RECORDS
  const displayedLeaves =
    activeTab === 'PENDING'
      ? requests
      : history

  // SUMMARY COUNTS
  const pendingCount = requests.length

  const approvedCount = history.filter(
    item => item.status === 'APPROVED'
  ).length

  const rejectedCount = history.filter(
    item => item.status === 'REJECTED'
  ).length

  // FORMAT DATE
  const formatDate = (date) => {
    if (!date) return '-'

    return new Date(date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  return (
    <section className="leaves-content">

      {/* CUSTOM NOTIFICATION */}
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* PAGE HEADING */}
      <div className="leaves-heading">
        <div>
          <h1>Student Leave Requests</h1>
          <p>Manage student leave applications.</p>
        </div>

        <button
          className="leaves-refresh"
          onClick={fetchLeaves}
          disabled={loading}
        >
          {loading ? 'Refreshing...' : '↻ Refresh'}
        </button>
      </div>

      {/* SUMMARY */}
      <div className="leaves-summary">

        <div className="leave-stat">
          <span>Pending Requests</span>
          <h2>{pendingCount}</h2>
        </div>

        <div className="leave-stat approved">
          <span>Approved Requests</span>
          <h2>{approvedCount}</h2>
        </div>

        <div className="leave-stat rejected">
          <span>Rejected Requests</span>
          <h2>{rejectedCount}</h2>
        </div>

      </div>

      {/* LEAVE RECORDS */}
      <div className="leaves-card">

        {/* TABS */}
        <div className="leaves-tabs">

          <button
            className={activeTab === 'PENDING' ? 'active' : ''}
            onClick={() => {
              setActiveTab('PENDING')
              setMessage('')
              setError('')
            }}
          >
            Pending ({requests.length})
          </button>

          <button
            className={activeTab === 'HISTORY' ? 'active' : ''}
            onClick={() => {
              setActiveTab('HISTORY')
              setMessage('')
              setError('')
            }}
          >
            Leave History
          </button>

        </div>

        {/* TABLE CONTENT */}
        {loading ? (

          <Skeleton label="Loading leave requests..." />

        ) : displayedLeaves.length === 0 ? (

          <p className="leaves-message">
            No {activeTab.toLowerCase()} leave records found.
          </p>

        ) : (

          <div className="leaves-table-wrapper">

            <table className="leaves-table">

              <thead>
                <tr>
                  <th>S.No</th>
                  <th>Student</th>
                  <th>Register Number</th>
                  <th>Leave Type</th>
                  <th>Reason</th>
                  <th>From Date</th>
                  <th>To Date</th>
                  <th>Status</th>

                  {activeTab === 'PENDING' && (
                    <th>Action</th>
                  )}
                </tr>
              </thead>

              <tbody>

                {displayedLeaves.map((item, index) => (

                  <tr key={item.id || item.leave_id}>

                    <td>{index + 1}</td>

                    <td>
                      {item.student_name || item.name || '-'}
                    </td>

                    <td>
                      {item.register_number || '-'}
                    </td>

                    <td>
                      {item.leave_type || '-'}
                    </td>

                    <td>
                      {item.reason || '-'}
                    </td>

                    <td>
                      {formatDate(item.from_date)}
                    </td>

                    <td>
                      {formatDate(item.to_date)}
                    </td>

                    <td>
                      <span
                        className={`leave-status ${item.status?.toLowerCase()}`}
                      >
                        {item.status || '-'}
                      </span>
                    </td>

                    {activeTab === 'PENDING' && (

                      <td>
                        <div className="leave-actions">

                          <button
                            className="leave-approve"
                            onClick={() =>
                              handleDecision(item.id, 'APPROVED')
                            }
                            disabled={processingId !== null}
                          >
                            {processingId === item.id
                              ? 'Processing...'
                              : 'Approve'}
                          </button>

                          <button
                            className="leave-reject"
                            onClick={() =>
                              handleDecision(item.id, 'REJECTED')
                            }
                            disabled={processingId !== null}
                          >
                            {processingId === item.id
                              ? 'Processing...'
                              : 'Reject'}
                          </button>

                        </div>
                      </td>

                    )}

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

      </div>

    </section>
  )
}

export default WardenLeaves
