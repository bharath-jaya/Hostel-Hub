import EmptyState from '../components/EmptyState'
import { DoorOpen as IDoorOpen } from 'lucide-react'

import { useState, useCallback } from 'react'
import API from '../api/axios'
import QRScanner from '../components/QRScanner'
import './GateManagement.css'

function GateManagement({ autoScan = false }) {
  const [registerNumber, setRegisterNumber] = useState('')
  const [student, setStudent] = useState(null)
  const [outpasses, setOutpasses] = useState([])
  const [selectedOutpass, setSelectedOutpass] = useState('')
  const [loading, setLoading] = useState(false)
  const [movementLoading, setMovementLoading] = useState(false)
  const [scanLoading, setScanLoading] = useState(false)
  const [showScanner, setShowScanner] = useState(autoScan)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`
  })

  const searchStudent = async (e) => {
    e.preventDefault()

    setLoading(true)
    setStudent(null)
    setOutpasses([])
    setSelectedOutpass('')
    setMessage('')
    setError('')

    try {
      const response = await API.get(
        `/gate/student/${encodeURIComponent(registerNumber.trim())}`,
        { headers: getHeaders() }
      )

      setStudent(response.data.student)
      setOutpasses(response.data.outpasses || [])
      setMessage('Student details fetched successfully')
    } catch (err) {
      setError(err.response?.data?.message || 'Student search failed')
    } finally {
      setLoading(false)
    }
  }

  const recordMovement = async (movementType) => {
    if (!student) return

    if (movementType === 'OUT' && !selectedOutpass) {
      setError('Please select an approved outpass')
      return
    }

    setMovementLoading(true)
    setMessage('')
    setError('')

    try {
      const payload = {
        student_id: student.id,
        movement_type: movementType
      }

      if (movementType === 'OUT') {
        payload.outpass_id = Number(selectedOutpass)
      }

      const response = await API.post(
        '/gate/movement',
        payload,
        { headers: getHeaders() }
      )

      setMessage(response.data.message)

      const updated = await API.get(
        `/gate/student/${encodeURIComponent(student.register_number)}`,
        { headers: getHeaders() }
      )

      setStudent(updated.data.student)
      setOutpasses(updated.data.outpasses || [])
      setSelectedOutpass('')
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to record movement')
    } finally {
      setMovementLoading(false)
    }
  }

  // Handle scanned Outpass or Leave QR
  const handleQRScan = useCallback(async (data) => {
    setScanLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await API.post(
        '/gate/scan',
        data,
        { headers: getHeaders() }
      )

      setMessage(response.data.message)
      setShowScanner(false)

      // Refresh student details if the student is currently searched
      if (student?.register_number) {
        try {
          const updated = await API.get(
            `/gate/student/${encodeURIComponent(student.register_number)}`,
            { headers: getHeaders() }
          )

          setStudent(updated.data.student)
          setOutpasses(updated.data.outpasses || [])
          setSelectedOutpass('')
        } catch (refreshError) {
          console.error('Student refresh error:', refreshError)
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'QR scan failed')
      setShowScanner(false)
    } finally {
      setScanLoading(false)
    }
  }, [student])

  return (
    <div className="gate-page">

      <header className="gate-page-header">
        <div>
          <p className="gate-eyebrow">ADITHYA INSTITUTE OF TECHNOLOGY</p>
          <h1>Gate Management</h1>
          <p>Scan QR codes or search students to record hostel gate movements.</p>
        </div>
        <div className="gate-header-icon"><IDoorOpen size={20} aria-hidden="true" /></div>
      </header>

      {/* QR SCANNER SECTION */}
      <section className="gate-search-card">
        <h2>QR Code Verification</h2>
        <p>Scan the student's approved Outpass or Leave QR code.</p>

        {!showScanner ? (
          <button
            type="button"
            onClick={() => {
              setMessage('')
              setError('')
              setShowScanner(true)
            }}
            disabled={scanLoading}
          >
            {scanLoading ? 'Processing...' : 'Scan Student QR'}
          </button>
        ) : (
          <div>
           <QRScanner
           onScan={handleQRScan}
           onClose={() => setShowScanner(false)}
         />
          </div>
        )}
      </section>

      {/* MANUAL STUDENT SEARCH */}
      <section className="gate-search-card">
        <h2>Search Student</h2>
        <p>Enter the student's register number to verify details.</p>

        <form onSubmit={searchStudent} className="gate-search-form">
          <input
            type="text"
            value={registerNumber}
            onChange={(e) => setRegisterNumber(e.target.value)}
            placeholder="Example: AIT101"
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? 'Searching...' : 'Search Student'}
          </button>
        </form>
      </section>

      {message && (
        <div className="gate-message success">{message}</div>
      )}

      {error && (
        <div className="gate-message error">{error}</div>
      )}

      {student && (
        <>
          <section className="gate-student-card">
            <div className="gate-student-heading">
              <div className="gate-student-avatar">
                {student.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2>{student.name}</h2>
                <p>{student.register_number}</p>
              </div>
            </div>

            <div className="gate-student-details">
              <div>
                <span>Student ID</span>
                <strong>{student.id}</strong>
              </div>
              <div>
                <span>Department</span>
                <strong>{student.department}</strong>
              </div>
              <div>
                <span>Room Number</span>
                <strong>{student.room_number}</strong>
              </div>
            </div>
          </section>

          <section className="gate-action-card">
            <h2>Gate Movement Verification</h2>
            <p>Verify the student's movement before recording.</p>

            <div className="gate-outpass-section">
              <label htmlFor="outpass">Approved Outpass</label>

              <select
                id="outpass"
                value={selectedOutpass}
                onChange={(e) => setSelectedOutpass(e.target.value)}
              >
                <option value="">Select approved outpass</option>

                {outpasses.map((pass) => (
                  <option key={pass.id} value={pass.id}>
                    #{pass.id} - {pass.destination} ({pass.reason})
                  </option>
                ))}
              </select>

              {outpasses.length === 0 && (
                <EmptyState message="No active approved outpass found." />
              )}
            </div>

            <div className="gate-action-buttons">
              <button
                className="gate-in-button"
                onClick={() => recordMovement('IN')}
                disabled={movementLoading}
              >
                {movementLoading ? 'Processing...' : '↙ Record IN'}
              </button>

              <button
                className="gate-out-button"
                onClick={() => recordMovement('OUT')}
                disabled={movementLoading || !selectedOutpass}
              >
                {movementLoading ? 'Processing...' : '↗ Record OUT'}
              </button>
            </div>

            <p className="gate-note">
              OUT requires a valid approved outpass within its permitted time.
              IN records the student's return.
            </p>
          </section>
        </>
      )}

    </div>
  )
}

export default GateManagement
