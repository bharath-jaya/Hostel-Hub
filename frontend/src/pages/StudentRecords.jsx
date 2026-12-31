import EmptyState from '../components/EmptyState'

import { useState } from 'react'
import API from '../api/axios'
import './StudentRecords.css'

function StudentRecords() {
  const [registerNumber, setRegisterNumber] = useState('')
  const [student, setStudent] = useState(null)
  const [outpasses, setOutpasses] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const searchStudent = async (e) => {
    e.preventDefault()

    if (!registerNumber.trim()) {
      setError('Please enter a register number')
      return
    }

    try {
      setLoading(true)
      setError('')
      setStudent(null)
      setOutpasses([])

      const token = localStorage.getItem('token')

      const response = await API.get(
        `/gate/student/${encodeURIComponent(registerNumber.trim())}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      setStudent(response.data.student)
      setOutpasses(response.data.outpasses || [])
    } catch (error) {
      console.error('Student Search Error:', error)
      setError(
        error.response?.data?.message ||
        'Unable to find student'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="student-records-content">

      {/* SEARCH SECTION */}
      <section className="records-search-section">
        <div className="records-section-heading">
          <h2>Find Student</h2>
          <p>Enter the student's register number to view details.</p>
        </div>

        <form className="records-search-form" onSubmit={searchStudent}>
          <input
            type="text"
            placeholder="Enter Register Number (Example: AIT101)"
            value={registerNumber}
            onChange={(e) => setRegisterNumber(e.target.value)}
          />

          <button type="submit" disabled={loading}>
            {loading ? 'Searching...' : 'Search Student'}
          </button>
        </form>

        {error && (
          <div className="records-error">
            {error}
          </div>
        )}
      </section>

      {/* STUDENT DETAILS */}
      {student && (
        <>
          <section className="records-student-section">

            <div className="records-section-heading">
              <h2>Student Information</h2>
              <p>Student profile details</p>
            </div>

            <div className="records-student-card">

              <div className="records-student-avatar">
                {student.name?.charAt(0)?.toUpperCase() || 'S'}
              </div>

              <div className="records-student-info">
                <h2>{student.name}</h2>
                <p>{student.register_number}</p>
              </div>

              <div className="records-details-grid">

                <div className="records-detail-item">
                  <span>Student ID</span>
                  <strong>{student.id}</strong>
                </div>

                <div className="records-detail-item">
                  <span>Department</span>
                  <strong>{student.department || 'N/A'}</strong>
                </div>

                <div className="records-detail-item">
                  <span>Room Number</span>
                  <strong>{student.room_number || 'N/A'}</strong>
                </div>

              </div>
            </div>
          </section>

          {/* OUTPASS DETAILS */}
          <section className="records-outpass-section">

            <div className="records-section-heading">
              <h2>Approved Outpasses</h2>
              <p>Outpasses that have not yet been marked as returned.</p>
            </div>

            <div className="records-outpass-card">

              {outpasses.length === 0 ? (
                <EmptyState message="No active approved outpasses found." />
              ) : (
                outpasses.map((outpass) => (
                  <div className="records-outpass-item" key={outpass.id}>

                    <div>
                      <h4>Outpass #{outpass.id}</h4>
                      <p>Reason: {outpass.reason}</p>
                      <p>Destination: {outpass.destination}</p>
                      <p>
                        Departure: {outpass.departure_time
                          ? new Date(outpass.departure_time).toLocaleString()
                          : 'N/A'}
                      </p>
                      <p>
                        Expected Return: {outpass.expected_return_time
                          ? new Date(outpass.expected_return_time).toLocaleString()
                          : 'N/A'}
                      </p>
                    </div>

                    <span className="records-approved-status">
                      APPROVED
                    </span>

                  </div>
                ))
              )}

            </div>
          </section>
        </>
      )}

    </div>
  )
}

export default StudentRecords
