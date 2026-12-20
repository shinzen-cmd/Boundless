import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) {
      return new Response(
        JSON.stringify({ sent: false, error: 'Missing Authorization token' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const { partnerId, title, body, data, channelId } = await req.json();
    if (!partnerId || !title || !body) {
      return new Response(
        JSON.stringify({ sent: false, error: 'Missing fields' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const admin = createClient(supabaseUrl, serviceRoleKey);

    // 1. Validate caller JWT
    const { data: authData, error: authErr } = await admin.auth.getUser(jwt);
    if (authErr || !authData?.user) {
      return new Response(
        JSON.stringify({ sent: false, error: 'Invalid or expired session' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // 2. Resolve caller profile and verify pairing relationship with partnerId
    const callerAuthId = authData.user.id;
    const callerEmail = (authData.user.email ?? '').toLowerCase();

    let callerQuery = admin
      .from('users')
      .select('id, partner_id, email')
      .eq('id', callerAuthId)
      .maybeSingle();
    let { data: caller } = await callerQuery;

    if (!caller && callerEmail) {
      const byEmail = await admin
        .from('users')
        .select('id, partner_id, email')
        .eq('email', callerEmail)
        .maybeSingle();
      caller = byEmail.data;
    }

    const { data: partner } = await admin
      .from('users')
      .select('id, partner_id, expo_push_token')
      .eq('id', partnerId)
      .maybeSingle();

    const isPaired = Boolean(
      caller &&
        partner &&
        caller.partner_id === partnerId &&
        partner.partner_id === caller.id
    );

    if (!isPaired) {
      return new Response(
        JSON.stringify({ sent: false, error: 'Caller is not paired with recipient' }),
        {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const token = partner?.expo_push_token;
    if (!token || !token.includes('ExponentPushToken')) {
      return new Response(
        JSON.stringify({ sent: false, reason: 'No token' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: token,
        sound: 'default',
        title,
        body,
        priority: 'high',
        channelId: channelId || 'default',
        mutableContent: true,
        data: data || {},
      }),
    });

    const pushResult = await pushRes.json();

    // Best-effort notification log (ignore if table is not yet migrated)
    try {
      await admin.from('notification_logs').insert([
        {
          sender_id: caller.id,
          receiver_id: partnerId,
          type: String(data?.type || 'default'),
          title: String(title),
          body: String(body),
          data: data || {},
          delivered: pushRes.ok,
        },
      ]);
    } catch {
      // Optional log table
    }

    return new Response(
      JSON.stringify({ sent: pushRes.ok, pushResult }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ sent: false, error: String(err) }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
