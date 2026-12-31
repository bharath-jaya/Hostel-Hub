
const express = require('express')
const bcrypt = require('bcryptjs')
const router = express.Router()
const pool = require('../db')
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware')

// ADD NEW STUDENT - Warden only
router.post(
  '/',
  verifyToken,
  authorizeRoles('WARDEN'),
  async (req, res) => {
    let client

    try {
      const {
        name,
        registerNumber,
        department,
        roomNumber,
        age,
        email,
        password
      } = req.body

      // Validate required fields
      if (
        !name?.trim() ||
        !registerNumber?.trim() ||
        !department?.trim() ||
        !email?.trim() ||
        !password
      ) {
        return res.status(400).json({
          message: 'Name, register number, department, email and password are required'
        })
      }

      if (password.length < 8) {
        return res.status(400).json({
          message: 'Password must contain at least 8 characters'
        })
      }

      if (
        age !== undefined &&
        age !== null &&
        age !== '' &&
        (!Number.isInteger(Number(age)) || Number(age) < 1 || Number(age) > 100)
      ) {
        return res.status(400).json({
          message: 'Please enter a valid age'
        })
      }

      if (
        roomNumber !== undefined &&
        roomNumber !== null &&
        roomNumber !== '' &&
        (!Number.isInteger(Number(roomNumber)) || Number(roomNumber) < 1)
      ) {
        return res.status(400).json({
          message: 'Please enter a valid room number'
        })
      }

      const cleanName = name.trim()
      const cleanRegisterNumber = registerNumber.trim()
      const cleanDepartment = department.trim()
      const cleanEmail = email.trim().toLowerCase()

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12)

      // Start database transaction
      client = await pool.connect()

      await client.query('BEGIN')

      // Insert student details
      const studentResult = await client.query(
        `INSERT INTO students
          (name, register_number, department, room_number, age)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, register_number, department, room_number, age`,
        [
          cleanName,
          cleanRegisterNumber,
          cleanDepartment,
          roomNumber === '' || roomNumber == null ? null : Number(roomNumber),
          age === '' || age == null ? null : Number(age)
        ]
      )

      const student = studentResult.rows[0]

      // Create student login account
      const userResult = await client.query(
        `INSERT INTO users
          (username, email, password_hash, role, student_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, username, email, role, student_id`,
        [
          cleanRegisterNumber,
          cleanEmail,
          hashedPassword,
          'STUDENT',
          student.id
        ]
      )

      // Save both records
      await client.query('COMMIT')

      return res.status(201).json({
        message: 'Student and login account created successfully',
        student,
        user: userResult.rows[0]
      })

    } catch (error) {
      if (client) {
        await client.query('ROLLBACK')
      }

      console.error('Add Student Error:', error)

      if (error.code === '23505') {
        return res.status(409).json({
          message: 'Register number, username or email already exists'
        })
      }

      return res.status(500).json({
        message: 'Unable to create student account'
      })

    } finally {
      if (client) {
        client.release()
      }
    }
  }
)


// GET all hostel students - Warden only
router.get(
  '/',
  verifyToken,
  authorizeRoles('WARDEN'),
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT id, name, register_number, department, room_number, age
         FROM students
          WHERE is_active = TRUE
          ORDER BY name ASC`
      )

      res.status(200).json({
        message: 'Students fetched successfully',
        students: result.rows
      })

    } catch (error) {
      console.error('Fetch Students Error:', error)

      res.status(500).json({
        message: 'Server error while fetching students'
      })
    }
  }
)

// VACATE STUDENT - Warden only
router.patch('/:id/vacate', verifyToken, authorizeRoles('WARDEN'), async (req, res) => {
  let client

  try {
    const studentId = Number(req.params.id)

    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ message: 'Invalid student ID' })
    }

    client = await pool.connect()
    await client.query('BEGIN')

    const result = await client.query(
      `UPDATE students
       SET is_active = FALSE,
           status = 'VACATED'
       WHERE id = $1 AND is_active = TRUE
       RETURNING id, name, register_number, is_active`,
      [studentId]
    )

    if (result.rows.length === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({
        message: 'Student not found or already vacated'
      })
    }

    // Disable the student's login too
    await client.query(
      `UPDATE users
       SET is_active = FALSE
       WHERE student_id = $1 AND role = 'STUDENT'`,
      [studentId]
    )

    await client.query('COMMIT')

    res.status(200).json({
      message: 'Student vacated successfully',
      student: result.rows[0]
    })
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    console.error('Vacate Student Error:', error)
    res.status(500).json({ message: 'Unable to vacate student' })
  } finally {
    if (client) client.release()
  }
})

 // EDIT STUDENT - Warden only
router.put('/:id', verifyToken, authorizeRoles('WARDEN'), async (req, res) => {
  let client

  try {
    const studentId = Number(req.params.id)
    const { name, registerNumber, department, roomNumber, age, email } = req.body

    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ message: 'Invalid student ID' })
    }

    if (
      !name?.trim() ||
      !registerNumber?.trim() ||
      !department?.trim() ||
      !email?.trim()
    ) {
      return res.status(400).json({
        message: 'Name, register number, department and email are required'
      })
    }

    if (
      age !== undefined && age !== null && age !== '' &&
      (!Number.isInteger(Number(age)) || Number(age) < 1 || Number(age) > 100)
    ) {
      return res.status(400).json({ message: 'Invalid age' })
    }

    if (
      roomNumber !== undefined && roomNumber !== null && roomNumber !== '' &&
      (!Number.isInteger(Number(roomNumber)) || Number(roomNumber) < 1)
    ) {
      return res.status(400).json({ message: 'Invalid room number' })
    }

    const cleanName = name.trim()
    const cleanRegisterNumber = registerNumber.trim()
    const cleanDepartment = department.trim()
    const cleanEmail = email.trim().toLowerCase()

    client = await pool.connect()
    await client.query('BEGIN')

    const studentResult = await client.query(
      `UPDATE students
       SET name = $1,
           register_number = $2,
           department = $3,
           room_number = $4,
           age = $5
       WHERE id = $6
       RETURNING id, name, register_number, department, room_number, age`,
      [
        cleanName,
        cleanRegisterNumber,
        cleanDepartment,
        roomNumber === '' || roomNumber == null ? null : Number(roomNumber),
        age === '' || age == null ? null : Number(age),
        studentId
      ]
    )

    if (studentResult.rows.length === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ message: 'Student not found' })
    }

    await client.query(
      `UPDATE users
       SET username = $1,
           email = $2
       WHERE student_id = $3
       AND role = 'STUDENT'`,
      [cleanRegisterNumber, cleanEmail, studentId]
    )

    await client.query('COMMIT')

    res.status(200).json({
      message: 'Student details updated successfully',
      student: studentResult.rows[0]
    })

  } catch (error) {
    if (client) await client.query('ROLLBACK')

    console.error('Edit Student Error:', error)

    if (error.code === '23505') {
      return res.status(409).json({
        message: 'Register number, username or email already exists'
      })
    }

    res.status(500).json({
      message: 'Unable to update student details'
    })

  } finally {
    if (client) client.release()
  }
})

 // GET SINGLE STUDENT DETAILS - Warden only
router.get('/:id', verifyToken, authorizeRoles('WARDEN'), async (req, res) => {
  try {
    const studentId = Number(req.params.id)

    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ message: 'Invalid student ID' })
    }

    const result = await pool.query(
      `SELECT
          s.id,
          s.name,
          s.register_number,
          s.department,
          s.room_number,
          s.age,
          u.email
       FROM students s
       LEFT JOIN users u
       ON s.id = u.student_id AND u.role = 'STUDENT'
       WHERE s.id = $1 AND s.is_active = TRUE`,
      [studentId]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Student not found' })
    }

    res.status(200).json({
      message: 'Student details fetched successfully',
      student: result.rows[0]
    })

  } catch (error) {
    console.error('Fetch Single Student Error:', error)
    res.status(500).json({
      message: 'Unable to fetch student details'
    })
  }
})

module.exports = router
