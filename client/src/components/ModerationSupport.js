import { Alert, Button, Card, Chip, CircularProgress, Divider, MenuItem, Stack, TextField, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import Moment from "react-moment";
import { getAllSupportTickets, replyToSupportTicket, updateSupportTicketStatus } from "../api/support";
import { useI18n } from "../helpers/i18n";

const STATUS = ["open","pending","resolved"];

const ModerationSupport = ({ user, onNotice, onError, logAction }) => {
  const { lang } = useI18n();
  const L = (fr,en)=> (lang==='fr'?fr:en);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [reply, setReply] = useState({});

  const load = async () => {
    setLoading(true);
    const res = await getAllSupportTickets(user);
    if (res.error) onError && onError(res.error);
    else setRows(res.data || []);
    setLoading(false);
  };
  useEffect(()=>{ load(); /* eslint-disable-next-line */ },[]);

  const setStatus = async (row, status) => {
    setBusy(row.id+status);
    const res = await updateSupportTicketStatus(user, row.ownerUid, row.id, status);
    setBusy("");
    if (res.error) { onError && onError(res.error); return; }
    onNotice && onNotice(L("Statut mis ? jour.","Status updated."));
    logAction && logAction({ action: "support_status", targetUid: row.ownerUid, detail: row.id+" -> "+status });
    load();
  };

  const sendReply = async (row) => {
    const msg = (reply[row.id] || "").trim();
    if (!msg) return;
    setBusy("reply"+row.id);
    const res = await replyToSupportTicket(user, row.ownerUid, row.id, msg);
    setBusy("");
    if (res.error) { onError && onError(res.error); return; }
    setReply((p)=>({...p,[row.id]:""}));
    onNotice && onNotice(L("R?ponse envoy?e.","Reply sent."));
    logAction && logAction({ action: "support_reply", targetUid: row.ownerUid, detail: row.id });
    load();
  };

  if (loading) return <Card sx={{p:3}}><Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={18}/><Typography color="text.secondary">{L("Chargement?","Loading?")}</Typography></Stack></Card>;
  if (rows.length === 0) return <Card sx={{p:3}}><Typography color="text.secondary">{L("Aucun ticket de support.","No support tickets.")}</Typography></Card>;

  return (
    <Stack spacing={2}>
      {rows.map((row) => (
        <Card key={row.ownerUid+"_"+row.id} sx={{p:2}}>
          <Stack spacing={1}>
            <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap" alignItems="center">
              <Typography sx={{fontWeight:700}}>{row.subject}</Typography>
              <Chip size="small" label={row.status} color={row.status==='open'?'warning':row.status==='resolved'?'success':'info'} />
            </Stack>
            <Typography variant="caption" color="text.secondary">
              @{row.username || row.ownerUid} ? {row.category} ? <Moment fromNow>{row.createdAt}</Moment>
            </Typography>
            <Typography variant="body2" sx={{whiteSpace:'pre-wrap'}}>{row.message}</Typography>
            {row.replies && (
              <BoxLikeReplies replies={row.replies} lang={lang} />
            )}
            <Divider />
            <Stack direction={{xs:'column', sm:'row'}} spacing={1}>
              <TextField size="small" fullWidth placeholder={L("R?pondre?","Reply?")} value={reply[row.id]||""} onChange={(e)=>setReply((p)=>({...p,[row.id]:e.target.value}))} />
              <Button variant="contained" disabled={busy==="reply"+row.id} onClick={()=>sendReply(row)}>{L("R?pondre","Reply")}</Button>
            </Stack>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              {STATUS.map((st)=>(
                <Button key={st} size="small" variant={row.status===st?"contained":"outlined"} disabled={busy===row.id+st} onClick={()=>setStatus(row, st)}>{st}</Button>
              ))}
            </Stack>
          </Stack>
        </Card>
      ))}
    </Stack>
  );
};

const BoxLikeReplies = ({ replies, lang }) => {
  const L = (fr,en)=> (lang==='fr'?fr:en);
  const items = Object.values(replies || {}).sort((a,b)=>(a.at||0)-(b.at||0));
  if (!items.length) return null;
  return (
    <Stack spacing={0.75} sx={{pl:1.5, borderLeft:'2px solid', borderColor:'divider'}}>
      {items.map((r, i) => (
        <div key={i}>
          <Typography variant="caption" color="text.secondary">{r.staff ? L("?quipe","Team") : L("Utilisateur","User")}{r.byName ? " (@"+r.byName+")":""}</Typography>
          <Typography variant="body2" sx={{whiteSpace:'pre-wrap'}}>{r.message}</Typography>
        </div>
      ))}
    </Stack>
  );
};

export default ModerationSupport;
