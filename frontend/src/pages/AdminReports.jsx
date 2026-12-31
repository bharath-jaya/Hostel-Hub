import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import { Check as ICheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './Admin.css'

const TABS = [
  { id: 'summary', label: 'Overall Summary' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'outpasses', label: 'Outpasses' },
  { id: 'leaves', label: 'Leaves' },
  { id: 'gate', label: 'Gate Movements' }
]

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function downloadCsv(filename, headers, rows) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(','))
  ]
  const blob = new Blob([csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;'
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function formatDate(value) {
  if (!value) return 'N/A'
  return new Date(value).toLocaleDateString('en-IN', { dateStyle: 'medium' })
}

function formatDateTime(value) {
  if (!value) return 'N/A'
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  })
}

function statusBadgeClass(status) {
  const s = String(status || '').toUpperCase()
  if (['PRESENT', 'APPROVED', 'IN', 'ACTIVE'].includes(s)) return 'success'
  if (['ABSENT', 'REJECTED', 'OUT', 'INACTIVE'].includes(s)) return 'danger'
  if (['PENDING'].includes(s)) return 'warning'
  if (['COMPLETED'].includes(s)) return 'navy'
  return 'muted'
}

function AdminReports() {
  const token = localStorage.getItem('token')

  const [activeTab, setActiveTab] = useState('summary')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('ALL')
  const [movementTypeFilter, setMovementTypeFilter] = useState('ALL')
  const [passTypeFilter, setPassTypeFilter] = useState('ALL')

  const [summaryData, setSummaryData] = useState(null)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [notification, setNotification] = useState(null)
  const notificationTimer = useRef(null)

  const showNotification = (type, message) => {
    if (notificationTimer.current) {
      clearTimeout(notificationTimer.current)
    }
    setNotification({ type, message })
    notificationTimer.current = setTimeout(() => {
      setNotification(null)
      notificationTimer.current = null
    }, 3500)
  }

  const closeNotification = () => {
    if (notificationTimer.current) {
      clearTimeout(notificationTimer.current)
      notificationTimer.current = null
    }
    setNotification(null)
  }

  useEffect(() => {
    return () => {
      if (notificationTimer.current) {
        clearTimeout(notificationTimer.current)
      }
    }
  }, [])

  const fetchReport = async (tab = activeTab, customFilters = null) => {
    const f = customFilters || {
      startDate,
      endDate,
      search,
      statusFilter,
      leaveTypeFilter,
      movementTypeFilter,
      passTypeFilter
    }

    if (f.startDate && f.endDate && f.startDate > f.endDate) {
      const msg = 'Start date cannot be after end date.'
      setError(msg)
      showNotification('error', msg)
      return
    }

    try {
      setLoading(true)
      setError('')

      const params = {}
      if (f.startDate) params.startDate = f.startDate
      if (f.endDate) params.endDate = f.endDate

      const headers = { Authorization: `Bearer ${token}` }

      if (tab === 'summary') {
        const res = await API.get('/admin/reports/summary', { headers, params })
        setSummaryData(res.data?.summary || null)
        setRecords([])
      } else if (tab === 'attendance') {
        if (f.statusFilter !== 'ALL') params.status = f.statusFilter
        if (f.search.trim()) params.search = f.search.trim()
        const res = await API.get('/admin/reports/attendance', { headers, params })
        setRecords(Array.isArray(res.data?.records) ? res.data.records : [])
      } else if (tab === 'outpasses') {
        if (f.statusFilter !== 'ALL') params.status = f.statusFilter
        if (f.search.trim()) params.search = f.search.trim()
        const res = await API.get('/admin/reports/outpasses', { headers, params })
        setRecords(Array.isArray(res.data?.records) ? res.data.records : [])
      } else if (tab === 'leaves') {
        if (f.statusFilter !== 'ALL') params.status = f.statusFilter
        if (f.leaveTypeFilter !== 'ALL') params.leaveType = f.leaveTypeFilter
        if (f.search.trim()) params.search = f.search.trim()
        const res = await API.get('/admin/reports/leaves', { headers, params })
        setRecords(Array.isArray(res.data?.records) ? res.data.records : [])
      } else if (tab === 'gate') {
        if (f.movementTypeFilter !== 'ALL') params.movementType = f.movementTypeFilter
        if (f.passTypeFilter !== 'ALL') params.passType = f.passTypeFilter
        if (f.search.trim()) params.search = f.search.trim()
        const res = await API.get('/admin/reports/gate-movements', { headers, params })
        setRecords(Array.isArray(res.data?.records) ? res.data.records : [])
      }
    } catch (err) {
      console.error('Admin Report Error:', err)
      const msg = err.response?.data?.message || 'Unable to load report'
      setError(msg)
      showNotification('error', msg)
    } finally {
      setLoading(false)
    }
  }

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setStatusFilter('ALL')
    setLeaveTypeFilter('ALL')
    setMovementTypeFilter('ALL')
    setPassTypeFilter('ALL')
    setSearch('')
    fetchReport(tabId, {
      startDate,
      endDate,
      search: '',
      statusFilter: 'ALL',
      leaveTypeFilter: 'ALL',
      movementTypeFilter: 'ALL',
      passTypeFilter: 'ALL'
    })
  }

  useEffect(() => {
    fetchReport('summary', {
      startDate: '',
      endDate: '',
      search: '',
      statusFilter: 'ALL',
      leaveTypeFilter: 'ALL',
      movementTypeFilter: 'ALL',
      passTypeFilter: 'ALL'
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleApplyFilters = (e) => {
    e.preventDefault()
    fetchReport(activeTab)
  }

  const handleClearFilters = () => {
    const cleared = {
      startDate: '',
      endDate: '',
      search: '',
      statusFilter: 'ALL',
      leaveTypeFilter: 'ALL',
      movementTypeFilter: 'ALL',
      passTypeFilter: 'ALL'
    }
    setStartDate('')
    setEndDate('')
    setSearch('')
    setStatusFilter('ALL')
    setLeaveTypeFilter('ALL')
    setMovementTypeFilter('ALL')
    setPassTypeFilter('ALL')
    fetchReport(activeTab, cleared)
  }

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10)

    if (activeTab === 'summary') {
      if (!summaryData) {
        showNotification('error', 'No summary data available to export.')
        return
      }
      const headers = ['Category', 'Metric', 'Value']
      const rows = [
        ['Students', 'Total', summaryData.students.total],
        ['Students', 'Active', summaryData.students.active],
        ['Students', 'Inactive', summaryData.students.inactive],
        ['Staff', 'Total Wardens', summaryData.staff.total_wardens],
        ['Staff', 'Active Wardens', summaryData.staff.active_wardens],
        ['Staff', 'Total Security', summaryData.staff.total_security],
        ['Staff', 'Active Security', summaryData.staff.active_security],
        ['Attendance', 'Total Records', summaryData.attendance.total_records],
        ['Attendance', 'Present', summaryData.attendance.present_count],
        ['Attendance', 'Absent', summaryData.attendance.absent_count],
        ['Attendance', 'Attendance Rate (%)', summaryData.attendance.attendance_rate],
        ['Outpasses', 'Total', summaryData.outpasses.total],
        ['Outpasses', 'Pending', summaryData.outpasses.pending],
        ['Outpasses', 'Approved', summaryData.outpasses.approved],
        ['Outpasses', 'Rejected', summaryData.outpasses.rejected],
        ['Outpasses', 'Completed', summaryData.outpasses.completed],
        ['Leaves', 'Total', summaryData.leaves.total],
        ['Leaves', 'Pending', summaryData.leaves.pending],
        ['Leaves', 'Approved', summaryData.leaves.approved],
        ['Leaves', 'Rejected', summaryData.leaves.rejected],
        ['Gate Movements', 'Total', summaryData.gate_movements.total],
        ['Gate Movements', 'IN', summaryData.gate_movements.total_in],
        ['Gate Movements', 'OUT', summaryData.gate_movements.total_out],
        ...(summaryData.departments || []).map((d) => [
          'Department Breakdown',
          d.department,
          `${d.active} active / ${d.total} total`
        ])
      ]
      downloadCsv(`hostel-summary-report-${stamp}.csv`, headers, rows)
      showNotification('success', 'Summary report exported as CSV.')
      return
    }

    if (records.length === 0) {
      showNotification('error', 'No filtered records to export.')
      return
    }

    if (activeTab === 'attendance') {
      downloadCsv(
        `attendance-report-${stamp}.csv`,
        ['Date', 'Student Name', 'Register No', 'Department', 'Room', 'Status', 'Marked At'],
        records.map((r) => [
          r.attendance_date ? String(r.attendance_date).slice(0, 10) : '',
          r.name,
          r.register_number,
          r.department || '',
          r.room_number ?? '',
          r.status,
          r.marked_at ? new Date(r.marked_at).toLocaleString('en-IN') : ''
        ])
      )
    } else if (activeTab === 'outpasses') {
      downloadCsv(
        `outpass-report-${stamp}.csv`,
        [
          'ID',
          'Student Name',
          'Register No',
          'Department',
          'Room',
          'Destination',
          'Reason',
          'Departure Time',
          'Expected Return',
          'Returned At',
          'Status',
          'Approved By'
        ],
        records.map((r) => [
          r.id,
          r.name,
          r.register_number,
          r.department || '',
          r.room_number ?? '',
          r.destination || '',
          r.reason || '',
          r.departure_time ? new Date(r.departure_time).toLocaleString('en-IN') : '',
          r.expected_return_time ? new Date(r.expected_return_time).toLocaleString('en-IN') : '',
          r.returned_at ? new Date(r.returned_at).toLocaleString('en-IN') : '',
          r.status,
          r.approved_by_name || ''
        ])
      )
    } else if (activeTab === 'leaves') {
      downloadCsv(
        `leave-report-${stamp}.csv`,
        [
          'ID',
          'Student Name',
          'Register No',
          'Department',
          'Room',
          'Leave Type',
          'Reason',
          'From Date',
          'To Date',
          'Status',
          'Approved By'
        ],
        records.map((r) => [
          r.id,
          r.name,
          r.register_number,
          r.department || '',
          r.room_number ?? '',
          r.leave_type,
          r.reason || '',
          r.from_date ? String(r.from_date).slice(0, 10) : '',
          r.to_date ? String(r.to_date).slice(0, 10) : '',
          r.status,
          r.approved_by_name || ''
        ])
      )
    } else if (activeTab === 'gate') {
      downloadCsv(
        `gate-movements-report-${stamp}.csv`,
        [
          'ID',
          'Student Name',
          'Register No',
          'Department',
          'Room',
          'Movement',
          'Pass Type',
          'Details',
          'Recorded By',
          'Movement Time'
        ],
        records.map((r) => [
          r.id,
          r.name,
          r.register_number,
          r.department || '',
          r.room_number ?? '',
          r.movement_type,
          r.pass_type,
          r.pass_details || '',
          r.recorded_by_name || '',
          r.movement_time ? new Date(r.movement_time).toLocaleString('en-IN') : ''
        ])
      )
    }

    showNotification('success', 'Filtered report exported as CSV.')
  }

  return (
    <div className="admin-page">
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* HEADING */}
      <div className="admin-page-heading">
        <div>
          <h2>Reports & Analytics</h2>
          <p>Real-time PostgreSQL reports with date-range filtering and CSV export.</p>
        </div>

        <div className="admin-page-actions">
          <button
            type="button"
            className="admin-btn-primary"
            onClick={handleExportCsv}
            disabled={loading}
          >
            ⬇ Export CSV
          </button>
        </div>
      </div>

      {/* REPORT TABS */}
      <div className="admin-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`admin-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => handleTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* FILTER BAR */}
      <form className="admin-table-card" onSubmit={handleApplyFilters}>
        <div className="admin-toolbar" style={{ marginBottom: 0 }}>
          <div className="admin-filters">
            <div className="admin-filter-group">
              <label htmlFor="report-start-date">Start Date</label>
              <input
                id="report-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="admin-filter-group">
              <label htmlFor="report-end-date">End Date</label>
              <input
                id="report-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            {activeTab !== 'summary' && (
              <div className="admin-filter-group">
                <label htmlFor="report-search">Search Student</label>
                <input
                  id="report-search"
                  type="text"
                  placeholder="Name or register no..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            )}

            {activeTab === 'attendance' && (
              <div className="admin-filter-group">
                <label htmlFor="att-status">Status</label>
                <select
                  id="att-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">All</option>
                  <option value="PRESENT">Present</option>
                  <option value="ABSENT">Absent</option>
                </select>
              </div>
            )}

            {activeTab === 'outpasses' && (
              <div className="admin-filter-group">
                <label htmlFor="out-status">Status</label>
                <select
                  id="out-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">All</option>
                  <option value="PENDING">Pending</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>
            )}

            {activeTab === 'leaves' && (
              <>
                <div className="admin-filter-group">
                  <label htmlFor="leave-status">Status</label>
                  <select
                    id="leave-status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="ALL">All</option>
                    <option value="PENDING">Pending</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>

                <div className="admin-filter-group">
                  <label htmlFor="leave-type">Leave Type</label>
                  <select
                    id="leave-type"
                    value={leaveTypeFilter}
                    onChange={(e) => setLeaveTypeFilter(e.target.value)}
                  >
                    <option value="ALL">All Types</option>
                    <option value="HOME">Home</option>
                    <option value="MEDICAL">Medical</option>
                    <option value="HOLIDAY">Holiday</option>
                  </select>
                </div>
              </>
            )}

            {activeTab === 'gate' && (
              <>
                <div className="admin-filter-group">
                  <label htmlFor="gate-movement">Movement</label>
                  <select
                    id="gate-movement"
                    value={movementTypeFilter}
                    onChange={(e) => setMovementTypeFilter(e.target.value)}
                  >
                    <option value="ALL">All</option>
                    <option value="IN">IN</option>
                    <option value="OUT">OUT</option>
                  </select>
                </div>

                <div className="admin-filter-group">
                  <label htmlFor="gate-pass">Pass Type</label>
                  <select
                    id="gate-pass"
                    value={passTypeFilter}
                    onChange={(e) => setPassTypeFilter(e.target.value)}
                  >
                    <option value="ALL">All Types</option>
                    <option value="OUTPASS">Outpass</option>
                    <option value="LEAVE">Leave</option>
                    <option value="MANUAL">Manual</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="admin-page-actions">
            <button
              type="submit"
              className="admin-btn-orange"
              disabled={loading}
            >
              Apply Filters
            </button>

            <button
              type="button"
              className="admin-btn-secondary"
              onClick={handleClearFilters}
              disabled={loading}
            >
              Clear
            </button>
          </div>
        </div>
      </form>

      {error && <div className="admin-error-box">{error}</div>}

      {/* CONTENT */}
      {loading ? (
        <div className="admin-table-card">
          <Skeleton label="Loading report data..." />
        </div>
      ) : activeTab === 'summary' ? (
        summaryData ? (
          <>
            <div className="admin-report-summary-grid">
              <div className="admin-report-box navy">
                <h3>Students Summary</h3>
                <div className="admin-report-kv">
                  <span>Total Students</span>
                  <strong>{summaryData.students.total}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Active Students</span>
                  <strong>{summaryData.students.active}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Inactive Students</span>
                  <strong>{summaryData.students.inactive}</strong>
                </div>
              </div>

              <div className="admin-report-box navy">
                <h3>Staff Summary</h3>
                <div className="admin-report-kv">
                  <span>Wardens (Active / Total)</span>
                  <strong>
                    {summaryData.staff.active_wardens} / {summaryData.staff.total_wardens}
                  </strong>
                </div>
                <div className="admin-report-kv">
                  <span>Security (Active / Total)</span>
                  <strong>
                    {summaryData.staff.active_security} / {summaryData.staff.total_security}
                  </strong>
                </div>
              </div>

              <div className="admin-report-box">
                <h3>Attendance Report</h3>
                <div className="admin-report-kv">
                  <span>Total Records</span>
                  <strong>{summaryData.attendance.total_records}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Present</span>
                  <strong>{summaryData.attendance.present_count}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Absent</span>
                  <strong>{summaryData.attendance.absent_count}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Attendance Rate</span>
                  <strong>{summaryData.attendance.attendance_rate}%</strong>
                </div>
              </div>

              <div className="admin-report-box">
                <h3>Outpass Report</h3>
                <div className="admin-report-kv">
                  <span>Total Outpasses</span>
                  <strong>{summaryData.outpasses.total}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Pending</span>
                  <strong>{summaryData.outpasses.pending}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Approved</span>
                  <strong>{summaryData.outpasses.approved}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Rejected</span>
                  <strong>{summaryData.outpasses.rejected}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Completed</span>
                  <strong>{summaryData.outpasses.completed}</strong>
                </div>
              </div>

              <div className="admin-report-box">
                <h3>Leave Report</h3>
                <div className="admin-report-kv">
                  <span>Total Leaves</span>
                  <strong>{summaryData.leaves.total}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Pending</span>
                  <strong>{summaryData.leaves.pending}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Approved</span>
                  <strong>{summaryData.leaves.approved}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Rejected</span>
                  <strong>{summaryData.leaves.rejected}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Home / Medical / Holiday</span>
                  <strong>
                    {summaryData.leaves.home} / {summaryData.leaves.medical} / {summaryData.leaves.holiday}
                  </strong>
                </div>
              </div>

              <div className="admin-report-box navy">
                <h3>Gate Movements</h3>
                <div className="admin-report-kv">
                  <span>Total Movements</span>
                  <strong>{summaryData.gate_movements.total}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>IN / OUT</span>
                  <strong>
                    {summaryData.gate_movements.total_in} / {summaryData.gate_movements.total_out}
                  </strong>
                </div>
                <div className="admin-report-kv">
                  <span>Outpass Movements</span>
                  <strong>{summaryData.gate_movements.outpass_movements}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Leave Movements</span>
                  <strong>{summaryData.gate_movements.leave_movements}</strong>
                </div>
                <div className="admin-report-kv">
                  <span>Manual Movements</span>
                  <strong>{summaryData.gate_movements.manual_movements}</strong>
                </div>
              </div>
            </div>

            <div className="admin-table-card">
              <div className="admin-toolbar">
                <h3>Department Breakdown</h3>
              </div>

              {!summaryData.departments || summaryData.departments.length === 0 ? (
                <div className="admin-empty">No department data found.</div>
              ) : (
                <div className="admin-table-wrapper">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Department</th>
                        <th>Active Students</th>
                        <th>Total Students</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaryData.departments.map((dept) => (
                        <tr key={dept.department}>
                          <td className="admin-cell-strong">{dept.department}</td>
                          <td>{dept.active}</td>
                          <td>{dept.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="admin-table-card">
            <div className="admin-empty">No summary data available.</div>
          </div>
        )
      ) : (
        <div className="admin-table-card">
          <div className="admin-toolbar">
            <h3>
              {TABS.find((t) => t.id === activeTab)?.label} Records ({records.length})
            </h3>
          </div>

          {records.length === 0 ? (
            <div className="admin-empty">No records match the selected filters.</div>
          ) : (
            <div className="admin-table-wrapper">
              {activeTab === 'attendance' && (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Student</th>
                      <th>Register No</th>
                      <th>Department</th>
                      <th>Room</th>
                      <th>Status</th>
                      <th>Marked At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td>{formatDate(r.attendance_date)}</td>
                        <td className="admin-cell-strong">{r.name}</td>
                        <td>{r.register_number}</td>
                        <td>{r.department || '-'}</td>
                        <td>{r.room_number || 'N/A'}</td>
                        <td>
                          <span className={`admin-badge ${statusBadgeClass(r.status)}`}>
                            {r.status}
                          </span>
                        </td>
                        <td>{formatDateTime(r.marked_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'outpasses' && (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Register No</th>
                      <th>Destination</th>
                      <th>Reason</th>
                      <th>Departure</th>
                      <th>Expected Return</th>
                      <th>Status</th>
                      <th>Approved By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="admin-cell-strong">{r.name}</td>
                        <td>{r.register_number}</td>
                        <td>{r.destination || '-'}</td>
                        <td>{r.reason || '-'}</td>
                        <td>{formatDateTime(r.departure_time)}</td>
                        <td>{formatDateTime(r.expected_return_time)}</td>
                        <td>
                          <span className={`admin-badge ${statusBadgeClass(r.status)}`}>
                            {r.status}
                          </span>
                        </td>
                        <td>{r.approved_by_name || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'leaves' && (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Register No</th>
                      <th>Type</th>
                      <th>Reason</th>
                      <th>From Date</th>
                      <th>To Date</th>
                      <th>Status</th>
                      <th>Approved By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="admin-cell-strong">{r.name}</td>
                        <td>{r.register_number}</td>
                        <td>
                          <span className="admin-badge navy">{r.leave_type}</span>
                        </td>
                        <td>{r.reason || '-'}</td>
                        <td>{formatDate(r.from_date)}</td>
                        <td>{formatDate(r.to_date)}</td>
                        <td>
                          <span className={`admin-badge ${statusBadgeClass(r.status)}`}>
                            {r.status}
                          </span>
                        </td>
                        <td>{r.approved_by_name || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'gate' && (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Register No</th>
                      <th>Department</th>
                      <th>Movement</th>
                      <th>Pass Type</th>
                      <th>Details</th>
                      <th>Recorded By</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="admin-cell-strong">{r.name}</td>
                        <td>{r.register_number}</td>
                        <td>{r.department || '-'}</td>
                        <td>
                          <span className={`admin-badge ${statusBadgeClass(r.movement_type)}`}>
                            {r.movement_type}
                          </span>
                        </td>
                        <td>
                          <span className="admin-badge navy">{r.pass_type}</span>
                        </td>
                        <td>{r.pass_details || '-'}</td>
                        <td>{r.recorded_by_name || '-'}</td>
                        <td>{formatDateTime(r.movement_time)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default AdminReports
