import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import confirmDialog from '../lib/confirmDialog'
import { Check as ICheck, X as IX } from 'lucide-react'

import { useEffect, useState } from 'react'
import API from '../api/axios'
import './WardenOutpass.css'

function WardenOutpass() {
  const token = localStorage.getItem('token')

  const [requests, setRequests] = useState([])
  const [history, setHistory] = useState([])
  const [activeTab, setActiveTab] = useState('PENDING')
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [notification, setNotification] = useState(null)

  // CUSTOM NOTIFICATION
  const showNotification = (type, text) => {
    setNotification({ type, text })

    setTimeout(() => {
      setNotification(null)
    }, 3500)
  }

  // FETCH OUTPASS DATA
  const fetchOutpasses = async () => {
    try {
      setLoading(true)
      setError('')

      const [pendingResponse, historyResponse] = await Promise.all([
        API.get('/outpass/pending', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }),
        API.get('/outpass/history', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })
      ])

      setRequests(pendingResponse.data.requests || [])
      setHistory(historyResponse.data.history || [])

    } catch (err) {
      console.error('Outpass Fetch Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        'Unable to load outpass records'

      setError(errorMessage)
      showNotification('error', errorMessage)

    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOutpasses()
  }, [])

  // APPROVE OR REJECT OUTPASS
  const handleDecision = async (id, status) => {
    const action = status === 'APPROVED' ? 'approve' : 'reject'

    const confirmed = await confirmDialog(
      `Are you sure you want to ${action} this outpass?`, status === 'APPROVED' ? 'Approve outpass' : 'Reject outpass')

    if (!confirmed) return

    try {
      setProcessingId(id)
      setError('')
      setMessage('')

      const response = await API.patch(
        `/outpass/decision/${id}`,
        { status },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      const successMessage =
        response.data.message ||
        `Outpass ${action}d successfully`

      setMessage(successMessage)
      showNotification('success', successMessage)

      await fetchOutpasses()

    } catch (err) {
      console.error('Outpass Decision Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        `Unable to ${action} outpass`

      setError(errorMessage)
      showNotification('error', errorMessage)

    } finally {
      setProcessingId(null)
    }
  }

  // FILTER RECORDS
  const displayedRecords =
    activeTab === 'PENDING'
      ? requests
      : history.filter(
          (item) => item.status === activeTab
        )

  const pendingCount = requests.length

  const approvedCount = history.filter(
    (item) => item.status === 'APPROVED'
  ).length

  const rejectedCount = history.filter(
    (item) => item.status === 'REJECTED'
  ).length

  // FORMAT DATE
  const formatDate = (date) => {
    if (!date) return 'Not available'

    return new Date(date).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <section className="outpass-page-content">

      {/* CUSTOM NOTIFICATION */}
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* PAGE HEADING */}
      <div className="outpass-page-heading">
        <div>
          <h2>Student Outpass Requests</h2>
          <p>Manage student requests and approval history.</p>
        </div>

        <button
          className="outpass-refresh-button"
          onClick={fetchOutpasses}
          disabled={loading}
        >
          {loading ? 'Refreshing...' : '↻ Refresh'}
        </button>
      </div>

      {/* STATISTICS */}
      <div className="outpass-stats">

        <div className="outpass-stat-card">
          <span>Pending Requests</span>
          <h2>{pendingCount}</h2>
        </div>

        <div className="outpass-stat-card">
          <span>Approved Requests</span>
          <h2>{approvedCount}</h2>
        </div>

        <div className="outpass-stat-card">
          <span>Rejected Requests</span>
          <h2>{rejectedCount}</h2>
        </div>

      </div>

      {/* OUTPASS RECORDS */}
      <div className="outpass-content-card">

        <div className="outpass-heading">
          <h2>Outpass Records</h2>
          <p>View pending and previously processed requests.</p>
        </div>

        {/* TABS */}
        <div className="outpass-tabs">

          {['PENDING', 'APPROVED', 'REJECTED'].map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? 'active' : ''}
              onClick={() => {
                setActiveTab(tab)
                setMessage('')
                setError('')
              }}
            >
              {tab.charAt(0) + tab.slice(1).toLowerCase()}
            </button>
          ))}

        </div>

        {/* RECORDS */}
        {loading ? (

          <Skeleton label="Loading outpass records..." />

        ) : displayedRecords.length === 0 ? (

          <div className="outpass-empty">
            No {activeTab.toLowerCase()} outpass records found.
          </div>

        ) : (

          <div className="outpass-record-list">

            {displayedRecords.map((item) => (

              <div
                className="outpass-record"
                key={item.id || item.outpass_id}
              >

                <div className="outpass-record-header">

                  <div>
                    <h3>{item.student_name || 'Student'}</h3>

                    <p>
                      Register Number: {item.register_number || 'N/A'}
                    </p>

                    <p>
                      Room Number: {item.room_number || 'N/A'}
                    </p>
                  </div>

                  <span
                    className={`outpass-status ${item.status?.toLowerCase()}`}
                  >
                    {item.status}
                  </span>

                </div>

                <div className="outpass-details-grid">

                  <div>
                    <span>Reason</span>
                    <strong>{item.reason || 'N/A'}</strong>
                  </div>

                  <div>
                    <span>Destination</span>
                    <strong>{item.destination || 'N/A'}</strong>
                  </div>

                  <div>
                    <span>Departure Time</span>
                    <strong>{formatDate(item.departure_time)}</strong>
                  </div>

                  <div>
                    <span>Expected Return</span>
                    <strong>{formatDate(item.expected_return_time)}</strong>
                  </div>

                  <div>
                    <span>Requested On</span>
                    <strong>{formatDate(item.created_at)}</strong>
                  </div>

                </div>

                {/* APPROVE / REJECT */}
                {activeTab === 'PENDING' && (

                  <div className="outpass-actions">

                    <button
                      className="outpass-reject-button"
                      onClick={() =>
                        handleDecision(item.id, 'REJECTED')
                      }
                      disabled={processingId !== null}
                    >
                      {processingId === item.id
                        ? 'Processing...'
                        : 'Reject'}
                    </button>

                    <button
                      className="outpass-approve-button"
                      onClick={() =>
                        handleDecision(item.id, 'APPROVED')
                      }
                      disabled={processingId !== null}
                    >
                      {processingId === item.id
                        ? 'Processing...'
                        : 'Approve'}
                    </button>

                  </div>

                )}

              </div>

            ))}

          </div>

        )}

      </div>

    </section>
  )
}

export default WardenOutpass
