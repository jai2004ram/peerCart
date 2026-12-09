// @ts-nocheck
Deno.serve(async (req: Request) => {
  try {
    const payload = await req.json();
    const record = payload.record;
    if (!record) {
      return new Response('No record', { status: 400 });
    }

    const resendKey = Deno.env.get('RESEND_API_KEY');
    if (!resendKey) {
      return new Response('Missing RESEND_API_KEY', { status: 500 });
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'PeerCart Alerts <onboarding@resend.dev>',
        to: 'jairam11gupta@gmail.com',
        subject: `🚨 PeerCart: User Reported (${record.reason || 'Report'})`,
        html: `
          <h2>New User Report on PeerCart</h2>
          <p><strong>Reporter ID:</strong> ${record.reporter_id}</p>
          <p><strong>Reported User ID:</strong> ${record.reported_user_id}</p>
          <p><strong>Reason:</strong> ${record.reason || 'Not specified'}</p>
          <p><strong>Details:</strong> ${record.details || 'None provided'}</p>
          <p><strong>Time:</strong> ${record.created_at || new Date().toISOString()}</p>
        `,
      }),
    });

    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: res.ok ? 200 : 500,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
