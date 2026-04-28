const express = require('express');
const cors = require('cors'); // 👈 add this
const supabase = require('./supabase');

const app = express();

// middleware
app.use(cors()); // 👈 VERY IMPORTANT
app.use(express.json());

// test route
app.get('/', (req, res) => {
  res.send('Server is working 🚀');
});


// ✅ INSERT APPOINTMENT
app.post('/appointment', async (req, res) => {
  const { name, email, phone, date, doctor,user_email } = req.body;

  const { data, error } = await supabase
    .from('appointments')
    .insert([{ name, email, phone, date, doctor,user_email}]);

  if (error) {
    console.log(error);
    return res.status(400).json({ error: error.message });
  }

  res.json({ message: "Appointment booked successfully" });
});


//  GET ALL APPOINTMENTS (IMPORTANT)
app.get('/appointments', async (req, res) => {
  const { data, error } = await supabase
    .from('appointments')
    .select('*');

  if (error) {
    console.log(error);
    return res.status(400).json({ error: error.message });
  }

  res.json(data);
});
// ➤ ADD CHECKUP
app.post('/checkup', async (req, res) => {
  const { hospital, specialist, fees } = req.body;

  if (!hospital || !specialist || !fees) {
    return res.json({ error: "All fields required ❌" });
  }

  const { data, error } = await supabase
    .from('checkups')
    .insert([{ hospital, specialist, fees }]);

  if (error) {
    console.log(error);
    return res.json({ error: error.message });
  }

  res.json({ message: "Checkup booked successfully ✅" });
});


// ➤ GET CHECKUPS
app.get('/checkups', async (req, res) => {
  const { data, error } = await supabase
    .from('checkups')
    .select('*');

  if (error) return res.json({ error: error.message });

  res.json(data);
});


// ➤ DELETE CHECKUP
app.delete('/checkup/:id', async (req, res) => {
  const id = req.params.id;

  const { error } = await supabase
    .from('checkups')
    .delete()
    .eq('id', id);

  if (error) return res.json({ error: error.message });

  res.json({ message: "Deleted successfully 🗑️" });
});
app.post('/checkup', async (req, res) => {
  const { hospital, specialist, fees, user_email } = req.body;

  const { error } = await supabase
    .from('checkups')
    .insert([{ hospital, specialist, fees, user_email }]);

  if (error) return res.json({ error: error.message });

  res.json({ message: "Checkup saved ✅" });
});
app.get('/checkups/:email', async (req, res) => {
  const email = req.params.email;

  const { data } = await supabase
    .from('checkups')
    .select('*')
    .eq('user_email', email); // 👈 FILTER

  res.json(data);
});
app.post('/appointment', async (req, res) => {
  const { name, doctor, date, user_email } = req.body;

  await supabase
    .from('appointments')
    .insert([{ name, doctor, date, user_email }]);

  res.json({ message: "Saved" });
});
// start server
app.listen(3000, () => {
  console.log('Server running on port 3000');
});
