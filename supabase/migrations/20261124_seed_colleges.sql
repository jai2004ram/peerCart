-- Seed popular colleges and institutions so students find them instantly
-- Run this in Supabase SQL Editor if you want instant suggestions!

INSERT INTO public.colleges (name, short_name, city, state)
VALUES 
  ('Ajay Kumar Garg Engineering College', 'AKGEC', 'Ghaziabad', 'Uttar Pradesh'),
  ('ABES Engineering College', 'ABES', 'Ghaziabad', 'Uttar Pradesh'),
  ('KIET Group of Institutions', 'KIET', 'Ghaziabad', 'Uttar Pradesh'),
  ('JSS Academy of Technical Education', 'JSSATE', 'Noida', 'Uttar Pradesh'),
  ('Jaypee Institute of Information Technology', 'JIIT', 'Noida', 'Uttar Pradesh'),
  ('Galgotias University / GCET', 'Galgotias', 'Greater Noida', 'Uttar Pradesh'),
  ('IIT Delhi', 'IITD', 'New Delhi', 'Delhi'),
  ('Delhi Technological University', 'DTU', 'New Delhi', 'Delhi'),
  ('Netaji Subhas University of Technology', 'NSUT', 'New Delhi', 'Delhi'),
  ('IIT Bombay', 'IITB', 'Mumbai', 'Maharashtra'),
  ('BITS Pilani', 'BITS', 'Pilani', 'Rajasthan')
ON CONFLICT DO NOTHING;

-- Ensure authenticated users can insert new colleges when they don't find theirs
DROP POLICY IF EXISTS "Colleges insertable by authenticated users" ON public.colleges;
CREATE POLICY "Colleges insertable by authenticated users"
ON public.colleges FOR INSERT
TO authenticated
WITH CHECK (true);
