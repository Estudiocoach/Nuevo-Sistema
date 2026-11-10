import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  MessageSquare, 
  Send, 
  Plus, 
  Users, 
  Search, 
  Paperclip, 
  Hash, 
  Pin, 
  X, 
  Link as LinkIcon, 
  Reply, 
  Calendar, 
  ArrowLeft,
  ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { Client, User, Quarter, ClientChatRoom, ClientChatMessage, UserRole } from '../types';
import { fetchCollectionFromMySQL, saveDocToMySQL } from '../services/mysqlData';
import { collection, query, where, onSnapshot, doc, setDoc } from 'firebase/firestore';
import { db } from '../services/firebase';

interface ClientChatModuleProps {
  activeClientId: string;
  selectedClientObj: Client | null;
  activeQuarter: Quarter;
  currentUser: User;
  allUsers: User[];
  allClients: Client[];
}

const DEFAULT_ROOM_CATEGORIES = ['General', 'Estrategia', 'Diseño', 'Producción', 'Revisión', 'Feedback'];

export const ClientChatModule: React.FC<ClientChatModuleProps> = ({
  activeClientId,
  selectedClientObj,
  activeQuarter,
  currentUser,
  allUsers,
  allClients
}) => {
  const [rooms, setRooms] = useState<ClientChatRoom[]>([]);
  const [messages, setMessages] = useState<ClientChatMessage[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  
  // Responsive mobile view state: 'rooms' (list of channels) | 'chat' (active conversation) | 'team' (assigned roster)
  const [mobileTab, setMobileTab] = useState<'rooms' | 'chat' | 'team'>('chat');

  // UI states
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [showNewRoomModal, setShowNewRoomModal] = useState(false);
  const [showTeamSidebar, setShowTeamSidebar] = useState(true);
  const [replyingTo, setReplyingTo] = useState<ClientChatMessage | null>(null);

  // New room form state
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState('General');
  const [newRoomDescription, setNewRoomDescription] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Filter team members assigned to current brand
  const currentClient = useMemo(() => {
    if (!activeClientId || activeClientId === 'all') return selectedClientObj || allClients[0] || null;
    return allClients.find(c => c.id === activeClientId) || selectedClientObj || null;
  }, [activeClientId, selectedClientObj, allClients]);

  const assignedTeamMembers = useMemo(() => {
    if (!currentClient) return allUsers;
    const assignedIds = currentClient.assignedUsers || [];
    if (assignedIds.length === 0) return allUsers;
    
    return allUsers.filter(u => 
      u.role === 'admin' || 
      u.role === 'director' || 
      assignedIds.includes(u.id) || 
      u.assignedClientIds?.includes(currentClient.id) ||
      u.email === 'administracion@estudiocoach.com'
    );
  }, [currentClient, allUsers]);

  // Load Rooms for Active Client & Quarter
  useEffect(() => {
    if (!currentClient) return;

    let isMounted = true;

    const qRooms = query(
      collection(db, 'chat_rooms'),
      where('clientId', '==', currentClient.id),
      where('quarter', '==', activeQuarter)
    );

    const unsubRooms = onSnapshot(qRooms, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }) as ClientChatRoom);
      if (isMounted) {
        setRooms(docs);
        if (docs.length > 0 && (!activeRoomId || !docs.some(r => r.id === activeRoomId))) {
          setActiveRoomId(docs[0].id);
        }
      }
    }, (err) => {
      console.warn("Firestore chat_rooms offline/quota error, fetching from MySQL API:", err);
      fetchCollectionFromMySQL<ClientChatRoom>('chat_rooms').then(allR => {
        if (!isMounted) return;
        const filtered = allR.filter(r => r.clientId === currentClient.id && r.quarter === activeQuarter);
        setRooms(filtered);
        if (filtered.length > 0 && (!activeRoomId || !filtered.some(r => r.id === activeRoomId))) {
          setActiveRoomId(filtered[0].id);
        }
      });
    });

    return () => {
      isMounted = false;
      unsubRooms();
    };
  }, [currentClient?.id, activeQuarter]);

  // Ensure at least 1 default general room exists when no rooms are present
  useEffect(() => {
    if (rooms.length === 0 && currentClient) {
      const defaultRoomId = `room_${currentClient.id}_${activeQuarter}_general`;
      const defaultRoom: ClientChatRoom = {
        id: defaultRoomId,
        clientId: currentClient.id,
        quarter: activeQuarter,
        name: 'General',
        description: 'Canal general de conversación del equipo para esta marca',
        category: 'General',
        createdBy: 'system',
        createdAt: new Date().toISOString(),
        isPinned: true
      };

      saveDocToMySQL('chat_rooms', defaultRoomId, defaultRoom).catch(() => {});
      setDoc(doc(db, 'chat_rooms', defaultRoomId), defaultRoom).catch(() => {});
      setRooms([defaultRoom]);
      setActiveRoomId(defaultRoomId);
    }
  }, [rooms.length, currentClient?.id, activeQuarter]);

  // Load Messages for Active Room
  useEffect(() => {
    if (!activeRoomId || !currentClient) return;

    let isMounted = true;

    const qMsgs = query(
      collection(db, 'chat_messages'),
      where('roomId', '==', activeRoomId)
    );

    const unsubMsgs = onSnapshot(qMsgs, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }) as ClientChatMessage);
      docs.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
      if (isMounted) {
        setMessages(docs);
      }
    }, (err) => {
      console.warn("Firestore chat_messages offline/quota error, fetching from MySQL API:", err);
      fetchCollectionFromMySQL<ClientChatMessage>('chat_messages').then(allM => {
        if (!isMounted) return;
        const filtered = allM.filter(m => m.roomId === activeRoomId);
        filtered.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        setMessages(filtered);
      });
    });

    return () => {
      isMounted = false;
      unsubMsgs();
    };
  }, [activeRoomId, currentClient?.id]);

  // Auto scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, mobileTab]);

  const activeRoom = useMemo(() => {
    return rooms.find(r => r.id === activeRoomId) || rooms[0] || null;
  }, [rooms, activeRoomId]);

  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const queryLower = searchQuery.toLowerCase();
    return messages.filter(m => 
      m.text.toLowerCase().includes(queryLower) || 
      m.senderName.toLowerCase().includes(queryLower)
    );
  }, [messages, searchQuery]);

  // Handle Send Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() && !attachmentUrl.trim()) return;
    if (!activeRoom || !currentClient) {
      toast.error("Selecciona una sala de chat primero");
      return;
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    const newMsg: ClientChatMessage = {
      id: msgId,
      roomId: activeRoom.id,
      clientId: currentClient.id,
      quarter: activeQuarter,
      senderId: currentUser.id || currentUser.email || 'user',
      senderName: currentUser.name || currentUser.email.split('@')[0],
      senderAvatar: currentUser.avatar,
      senderRole: currentUser.role,
      text: inputText.trim(),
      createdAt: now,
      ...(replyingTo ? {
        replyToId: replyingTo.id,
        replyToPreview: {
          senderName: replyingTo.senderName,
          text: replyingTo.text.length > 50 ? replyingTo.text.substring(0, 50) + '...' : replyingTo.text
        }
      } : {}),
      ...(attachmentUrl.trim() ? {
        attachments: [{
          id: `att_${Date.now()}`,
          url: attachmentUrl.trim(),
          name: attachmentName.trim() || 'Archivo adjunto',
          type: attachmentUrl.includes('.png') || attachmentUrl.includes('.jpg') || attachmentUrl.includes('.jpeg') || attachmentUrl.includes('photos.') || attachmentUrl.includes('drive.google.com') ? 'image' : 'link'
        }]
      } : {})
    };

    setMessages(prev => [...prev, newMsg]);
    setInputText('');
    setAttachmentUrl('');
    setAttachmentName('');
    setShowAttachmentModal(false);
    setReplyingTo(null);

    try {
      await saveDocToMySQL('chat_messages', msgId, newMsg);
      await setDoc(doc(db, 'chat_messages', msgId), newMsg);

      const roomUpdate: Partial<ClientChatRoom> = {
        lastMessageText: newMsg.text || 'Archivo adjunto',
        lastMessageAt: now,
        lastMessageSender: newMsg.senderName
      };
      await saveDocToMySQL('chat_rooms', activeRoom.id, { ...activeRoom, ...roomUpdate });
      await setDoc(doc(db, 'chat_rooms', activeRoom.id), { ...activeRoom, ...roomUpdate }, { merge: true });
    } catch (err) {
      console.error("Error sending chat message:", err);
    }
  };

  // Handle Create New Room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim() || !currentClient) return;

    const roomId = `room_${currentClient.id}_${activeQuarter}_${Date.now()}`;
    const newRoom: ClientChatRoom = {
      id: roomId,
      clientId: currentClient.id,
      quarter: activeQuarter,
      name: newRoomName.trim(),
      category: newRoomCategory,
      description: newRoomDescription.trim() || `Sala de chat para ${newRoomName.trim()}`,
      createdBy: currentUser.name || currentUser.email,
      createdAt: new Date().toISOString()
    };

    try {
      await saveDocToMySQL('chat_rooms', roomId, newRoom);
      await setDoc(doc(db, 'chat_rooms', roomId), newRoom);

      setRooms(prev => [...prev, newRoom]);
      setActiveRoomId(roomId);
      setMobileTab('chat');
      setShowNewRoomModal(false);
      setNewRoomName('');
      setNewRoomDescription('');
      toast.success(`Sala "${newRoom.name}" creada correctamente`);
    } catch (err) {
      console.error("Error creating chat room:", err);
      toast.error("Error al crear la sala de chat");
    }
  };

  // Handle Toggle Reaction on Message
  const handleToggleReaction = async (msg: ClientChatMessage, emoji: string) => {
    const userId = currentUser.id || currentUser.email;
    const currentReactions = msg.reactions || {};
    const existingList = currentReactions[emoji] || [];

    const updatedList = existingList.includes(userId)
      ? existingList.filter(id => id !== userId)
      : [...existingList, userId];

    const updatedReactions = { ...currentReactions, [emoji]: updatedList };
    if (updatedList.length === 0) delete updatedReactions[emoji];

    const updatedMsg = { ...msg, reactions: updatedReactions };

    setMessages(prev => prev.map(m => m.id === msg.id ? updatedMsg : m));

    try {
      await saveDocToMySQL('chat_messages', msg.id, updatedMsg);
      await setDoc(doc(db, 'chat_messages', msg.id), { reactions: updatedReactions }, { merge: true });
    } catch (err) {
      console.error("Error updating reaction:", err);
    }
  };

  const handleMentionUser = (userName: string) => {
    const mentionTag = `@${userName.replace(/\s+/g, '')} `;
    setInputText(prev => prev + mentionTag);
    setMobileTab('chat');
    inputRef.current?.focus();
  };

  const getRoleBadgeStyle = (role?: UserRole) => {
    switch (role?.toLowerCase()) {
      case 'admin':
      case 'director':
        return 'bg-purple-50 text-purple-700 border-purple-200/80';
      case 'editor':
        return 'bg-blue-50 text-blue-700 border-blue-200/80';
      case 'designer':
        return 'bg-pink-50 text-pink-700 border-pink-200/80';
      case 'publisher':
      case 'publicador':
      case 'cm':
        return 'bg-amber-50 text-amber-700 border-amber-200/80';
      case 'client':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const formatRoleLabel = (role?: UserRole) => {
    switch (role?.toLowerCase()) {
      case 'admin': return 'Admin';
      case 'director': return 'Director';
      case 'editor': return 'Editor';
      case 'designer': return 'Diseñador';
      case 'publisher':
      case 'publicador': return 'Publicador';
      case 'cm': return 'CM';
      case 'client': return 'Cliente';
      default: return role || 'Equipo';
    }
  };

  const formatMessageTime = (isoString: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="w-full h-[calc(100vh-110px)] md:h-[calc(100vh-130px)] bg-white border border-slate-200/80 rounded-[20px] md:rounded-[24px] shadow-sm flex flex-col overflow-hidden animate-fade-in font-sans">
      
      {/* 1. TOP MODULE HEADER */}
      <div className="bg-white border-b border-slate-200/80 px-3.5 py-2.5 md:px-6 md:py-3.5 flex items-center justify-between gap-2.5 flex-wrap shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 md:w-9 md:h-9 rounded-[12px] md:rounded-[14px] bg-[#0F172A] text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
            <MessageSquare size={16} className="text-blue-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-xs md:text-sm font-black text-[#0F172A] uppercase italic tracking-tight truncate">
                Chat del Cliente
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[9px] md:text-[10px] font-black uppercase tracking-wider bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center gap-1 shrink-0">
                <Calendar size={10} /> {activeQuarter}
              </span>
              {currentClient && (
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200/60 truncate max-w-[160px]">
                  {currentClient.fantasyName || currentClient.name}
                </span>
              )}
            </div>
            <p className="hidden md:block text-[11px] text-slate-400 font-bold uppercase tracking-wider mt-0.5 truncate">
              Espacio de comunicación interna para el equipo asignado a la marca
            </p>
          </div>
        </div>

        {/* Header Action Tools */}
        <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
          {/* Mobile view switch bar (Shown on mobile screens < md) */}
          <div className="flex md:hidden items-center bg-slate-100 p-1 rounded-[12px] border border-slate-200/80">
            <button
              onClick={() => setMobileTab('rooms')}
              className={`px-2.5 py-1 text-[10px] font-black uppercase rounded-[8px] transition-all ${
                mobileTab === 'rooms' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Salas
            </button>
            <button
              onClick={() => setMobileTab('chat')}
              className={`px-2.5 py-1 text-[10px] font-black uppercase rounded-[8px] transition-all ${
                mobileTab === 'chat' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Chat
            </button>
            <button
              onClick={() => setMobileTab('team')}
              className={`px-2.5 py-1 text-[10px] font-black uppercase rounded-[8px] transition-all ${
                mobileTab === 'team' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Equipo
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative hidden sm:block">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Buscar conversación..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs bg-slate-100/70 border border-slate-200/80 rounded-[14px] outline-none focus:border-blue-500 focus:bg-white transition-all w-36 md:w-56 font-medium"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X size={12} />
              </button>
            )}
          </div>

          {/* Toggle Team Roster Sidebar Button (Desktop) */}
          <button
            onClick={() => setShowTeamSidebar(!showTeamSidebar)}
            className={`hidden md:flex px-3 py-1.5 text-xs font-black uppercase tracking-wider rounded-[14px] border transition-all items-center gap-1.5 ${
              showTeamSidebar 
                ? 'bg-blue-50 text-blue-600 border-blue-200/80' 
                : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50'
            }`}
          >
            <Users size={14} />
            <span>Equipo ({assignedTeamMembers.length})</span>
          </button>

          {/* Create Room Button */}
          <button
            onClick={() => setShowNewRoomModal(true)}
            className="px-2.5 py-1.5 md:px-3.5 md:py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded-[12px] md:rounded-[14px] transition-all shadow-sm flex items-center gap-1 text-[11px] md:text-xs font-black uppercase tracking-wider min-h-[36px]"
          >
            <Plus size={14} className="text-blue-400 shrink-0" />
            <span className="hidden sm:inline">Nueva Sala</span>
          </button>
        </div>
      </div>

      {/* 2. MAIN 3-COLUMN INTEGRATED WORKSPACE */}
      <div className="flex-1 flex overflow-hidden min-h-0 bg-[#F8FAFC]">
        
        {/* LEFT COLUMN: ROOMS / CANALES SIDEBAR */}
        <div className={`
          w-full md:w-64 lg:w-72 bg-slate-50/80 border-r border-slate-200/80 flex flex-col shrink-0
          ${mobileTab === 'rooms' ? 'flex' : 'hidden md:flex'}
        `}>
          {/* Header Title */}
          <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">
              <Hash size={13} className="text-blue-600" />
              <span>Salas de Chat</span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-slate-200/60 text-slate-600">
              {rooms.length}
            </span>
          </div>

          {/* Rooms list */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {rooms.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 italic font-medium">
                No hay salas creadas aún para {activeQuarter}.
              </div>
            ) : (
              rooms.map(room => {
                const isActive = room.id === activeRoomId;
                return (
                  <button
                    key={room.id}
                    onClick={() => {
                      setActiveRoomId(room.id);
                      setMobileTab('chat');
                    }}
                    className={`w-full text-left p-3 md:p-2.5 rounded-[16px] transition-all duration-200 flex items-start gap-2.5 group ${
                      isActive 
                        ? 'bg-[#0F172A] text-white shadow-md shadow-slate-900/10' 
                        : 'text-slate-600 hover:bg-slate-200/60 hover:text-[#0F172A]'
                    }`}
                  >
                    <div className={`mt-0.5 p-1 rounded-[10px] ${
                      isActive 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-slate-200/80 text-slate-500 group-hover:text-blue-600'
                    }`}>
                      <Hash size={13} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold truncate tracking-tight">{room.name}</span>
                        {room.isPinned && <Pin size={10} className="text-amber-400 shrink-0" />}
                      </div>
                      {room.lastMessageText ? (
                        <p className={`text-[10px] truncate mt-0.5 ${isActive ? 'text-slate-300' : 'text-slate-400'}`}>
                          <span className="font-semibold">{room.lastMessageSender}:</span> {room.lastMessageText}
                        </p>
                      ) : (
                        <p className={`text-[10px] truncate mt-0.5 italic ${isActive ? 'text-slate-400' : 'text-slate-400'}`}>
                          Sin mensajes aún
                        </p>
                      )}
                    </div>
                    <ChevronRight size={14} className="md:hidden text-slate-400 self-center" />
                  </button>
                );
              })
            )}
          </div>

          {/* Current User Badge Footer */}
          <div className="p-3 border-t border-slate-200/80 bg-white flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[12px] bg-[#0F172A] text-white flex items-center justify-center font-black text-xs shrink-0 shadow-sm">
              {currentUser.name?.[0] || currentUser.email[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[#0F172A] truncate tracking-tight">{currentUser.name || currentUser.email.split('@')[0]}</p>
              <span className={`inline-block px-1.5 py-0.1 text-[8px] font-black uppercase rounded tracking-wider border ${getRoleBadgeStyle(currentUser.role)}`}>
                {formatRoleLabel(currentUser.role)}
              </span>
            </div>
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-sm" title="En línea" />
          </div>
        </div>

        {/* CENTER COLUMN: MAIN CHAT MESSAGES AREA */}
        <div className={`
          flex-1 flex-col bg-white min-w-0 w-full
          ${mobileTab === 'chat' ? 'flex' : 'hidden md:flex'}
        `}>
          
          {/* Active Room Sub-Header */}
          {activeRoom ? (
            <div className="bg-white border-b border-slate-200/80 px-3.5 py-2.5 md:px-6 md:py-3 flex items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {/* Back to rooms list button on mobile */}
                <button
                  onClick={() => setMobileTab('rooms')}
                  className="md:hidden p-1.5 text-slate-600 hover:text-blue-600 rounded-[10px] bg-slate-100"
                  title="Volver a las salas"
                >
                  <ArrowLeft size={16} />
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Hash size={16} className="text-blue-600 shrink-0" />
                    <h3 className="text-xs md:text-sm font-black text-[#0F172A] tracking-tight truncate">{activeRoom.name}</h3>
                    {activeRoom.category && (
                      <span className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200/80 shrink-0">
                        {activeRoom.category}
                      </span>
                    )}
                  </div>
                  {activeRoom.description && (
                    <p className="text-[10px] md:text-[11px] text-slate-400 font-medium mt-0.5 truncate">{activeRoom.description}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setMobileTab('team')}
                  className="md:hidden px-2.5 py-1 text-[10px] font-black uppercase rounded-[10px] bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center gap-1"
                >
                  <Users size={12} />
                  <span>{assignedTeamMembers.length}</span>
                </button>
                <span className="hidden md:inline-block text-xs text-slate-400 font-bold uppercase tracking-wider shrink-0">
                  {filteredMessages.length} Mensajes
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-white border-b border-slate-200/80 px-4 py-3 text-xs text-slate-400 font-bold italic">
              Selecciona una sala para comenzar a conversar
            </div>
          )}

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-3.5 md:p-6 space-y-3.5 bg-[#F8FAFC]">
            {filteredMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6">
                <div className="w-12 h-12 rounded-[20px] bg-blue-50 text-blue-600 flex items-center justify-center mb-3 shadow-inner">
                  <MessageSquare size={24} />
                </div>
                <h4 className="text-sm font-bold text-[#0F172A]">No hay mensajes en esta sala aún</h4>
                <p className="text-xs text-slate-400 max-w-sm mt-1 leading-relaxed">
                  Escribe un mensaje abajo para iniciar la conversación con el equipo asignado a la marca.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg, index) => {
                const isMe = msg.senderId === currentUser.id || msg.senderId === currentUser.email;
                return (
                  <div 
                    key={msg.id || index}
                    className={`flex items-start gap-2.5 md:gap-3 group animate-fade-in ${isMe ? 'flex-row-reverse' : ''}`}
                  >
                    {/* User Avatar */}
                    <div className="w-8 h-8 md:w-9 md:h-9 rounded-[12px] md:rounded-[14px] bg-[#0F172A] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-sm border border-slate-200/60">
                      {msg.senderAvatar ? (
                        <img src={msg.senderAvatar} alt="" className="w-full h-full rounded-[12px] md:rounded-[14px] object-cover" />
                      ) : (
                        msg.senderName?.[0] || 'U'
                      )}
                    </div>

                    {/* Message Bubble Container */}
                    <div className={`max-w-[85%] sm:max-w-[75%] ${isMe ? 'items-end text-right' : 'items-start'}`}>
                      {/* Sender Info Header */}
                      <div className={`flex items-center gap-1.5 mb-1 px-1 text-xs ${isMe ? 'flex-row-reverse' : ''}`}>
                        <span className="font-bold text-[#0F172A] tracking-tight text-[11px] md:text-xs">{msg.senderName}</span>
                        <span className={`px-1.5 py-0.1 rounded text-[8px] font-black uppercase tracking-wider border ${getRoleBadgeStyle(msg.senderRole)}`}>
                          {formatRoleLabel(msg.senderRole)}
                        </span>
                        <span className="text-[9px] md:text-[10px] text-slate-400">{formatMessageTime(msg.createdAt)}</span>
                      </div>

                      {/* Reply preview if exists */}
                      {msg.replyToPreview && (
                        <div className={`p-2 mb-1 rounded-[12px] text-xs bg-slate-200/70 border-l-4 border-blue-600 text-slate-700 ${isMe ? 'text-right' : 'text-left'}`}>
                          <p className="font-bold text-[10px] text-blue-700">{msg.replyToPreview.senderName}:</p>
                          <p className="italic truncate">{msg.replyToPreview.text}</p>
                        </div>
                      )}

                      {/* Message Body Box */}
                      <div className={`p-3 md:p-3.5 rounded-[18px] md:rounded-[20px] text-xs leading-relaxed shadow-sm relative group/bubble ${
                        isMe 
                          ? 'bg-blue-600 text-white rounded-tr-none' 
                          : 'bg-white text-slate-800 border border-slate-200/80 rounded-tl-none'
                      }`}>
                        {/* Text */}
                        <p className="whitespace-pre-wrap break-words text-xs md:text-xs">{msg.text}</p>

                        {/* Attachments preview */}
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mt-2.5 space-y-2">
                            {msg.attachments.map((att) => (
                              <a
                                key={att.id}
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className={`flex items-center gap-2 p-2 rounded-[14px] border transition-all ${
                                  isMe ? 'bg-blue-700/80 border-blue-500 text-white hover:bg-blue-700' : 'bg-slate-50 border-slate-200 text-blue-600 hover:bg-slate-100'
                                }`}
                              >
                                <LinkIcon size={14} />
                                <span className="font-bold underline truncate flex-1">{att.name}</span>
                              </a>
                            ))}
                          </div>
                        )}

                        {/* Quick Reaction Bar on Hover or Touch */}
                        <div className={`absolute top-2 -translate-y-full opacity-0 group-hover/bubble:opacity-100 transition-all flex items-center gap-1 bg-white border border-slate-200/80 p-1 rounded-full shadow-lg z-10 ${
                          isMe ? 'right-0' : 'left-0'
                        }`}>
                          {['👍', '❤️', '🚀', '👀', '✅'].map(emoji => (
                            <button
                              key={emoji}
                              onClick={() => handleToggleReaction(msg, emoji)}
                              className="px-1.5 py-0.5 hover:bg-slate-100 rounded-full text-xs transition-transform hover:scale-125 min-w-[28px] min-h-[28px] flex items-center justify-center"
                            >
                              {emoji}
                            </button>
                          ))}
                          <button
                            onClick={() => setReplyingTo(msg)}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded-full hover:bg-slate-100 min-w-[28px] min-h-[28px] flex items-center justify-center"
                            title="Responder a este mensaje"
                          >
                            <Reply size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Displayed Emoji Reactions */}
                      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                        <div className={`flex flex-wrap gap-1 mt-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                          {Object.entries(msg.reactions).map(([emoji, usersList]) => {
                            if (usersList.length === 0) return null;
                            const hasReacted = usersList.includes(currentUser.id || currentUser.email);
                            return (
                              <button
                                key={emoji}
                                onClick={() => handleToggleReaction(msg, emoji)}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 transition-all ${
                                  hasReacted 
                                    ? 'bg-blue-50 text-blue-600 border-blue-300' 
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span>{usersList.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* COMPOSER FOOTER */}
          <div className="p-2.5 md:p-4 bg-white border-t border-slate-200/80 shrink-0">
            {/* Replying banner if active */}
            {replyingTo && (
              <div className="mb-2 p-2 bg-blue-50 border border-blue-200/80 rounded-[14px] flex items-center justify-between text-xs text-blue-800">
                <div className="flex items-center gap-2 truncate">
                  <Reply size={14} className="text-blue-600 shrink-0" />
                  <span className="font-bold">Respondiendo a {replyingTo.senderName}:</span>
                  <span className="italic truncate">{replyingTo.text}</span>
                </div>
                <button onClick={() => setReplyingTo(null)} className="p-1 hover:bg-blue-100 rounded-lg text-blue-600 min-h-[32px] min-w-[32px] flex items-center justify-center">
                  <X size={14} />
                </button>
              </div>
            )}

            <form onSubmit={handleSendMessage} className="flex flex-col gap-2">
              <div className="flex items-center gap-2 bg-slate-100/70 border border-slate-200/80 rounded-[18px] p-1.5 md:p-2 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                <textarea
                  ref={inputRef}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={`Enviar a #${activeRoom?.name || 'sala'}...`}
                  rows={1}
                  className="flex-1 bg-transparent border-none outline-none text-sm md:text-xs text-[#0F172A] placeholder-slate-400 resize-none px-2 py-1 max-h-24 font-medium"
                />

                <button
                  type="button"
                  onClick={() => setShowAttachmentModal(true)}
                  className={`p-2 rounded-[12px] transition-all min-h-[38px] min-w-[38px] flex items-center justify-center ${attachmentUrl ? 'bg-blue-100 text-blue-700' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-200/60'}`}
                  title="Adjuntar enlace o archivo"
                >
                  <Paperclip size={16} />
                </button>

                <button
                  type="submit"
                  disabled={!inputText.trim() && !attachmentUrl.trim()}
                  className="p-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-[14px] transition-all shadow-sm flex items-center justify-center shrink-0 min-h-[38px] min-w-[38px]"
                >
                  <Send size={15} />
                </button>
              </div>

              {/* Quick attachment status badge */}
              {attachmentUrl && (
                <div className="flex items-center gap-2 text-xs text-blue-700 bg-blue-50 px-3 py-1.5 rounded-[12px] border border-blue-200/80 w-fit">
                  <LinkIcon size={12} />
                  <span className="font-bold truncate max-w-xs">{attachmentName || attachmentUrl}</span>
                  <button type="button" onClick={() => { setAttachmentUrl(''); setAttachmentName(''); }} className="text-blue-400 hover:text-blue-800">
                    <X size={12} />
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>

        {/* RIGHT COLUMN: BRAND TEAM ROSTER SIDEBAR */}
        <div className={`
          w-full md:w-64 bg-white border-l border-slate-200/80 flex flex-col shrink-0 animate-fade-in
          ${mobileTab === 'team' ? 'flex' : 'hidden md:' + (showTeamSidebar ? 'flex' : 'hidden')}
        `}>
          <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#0F172A] italic">
              <Users size={13} className="text-blue-600" />
              <span>Equipo Asignado</span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-50 text-blue-600 border border-blue-200/60">
              {assignedTeamMembers.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {assignedTeamMembers.map(member => {
              const memberName = member.name || member.email.split('@')[0];
              return (
                <div 
                  key={member.id} 
                  onClick={() => handleMentionUser(memberName)}
                  title={`Mencionar a @${memberName}`}
                  className="flex items-center gap-2.5 p-2.5 md:p-2 rounded-[14px] hover:bg-slate-100/70 transition-all border border-transparent hover:border-slate-200/60 cursor-pointer group"
                >
                  <div className="w-8 h-8 rounded-[12px] bg-[#0F172A] text-white font-bold text-xs flex items-center justify-center relative shrink-0 shadow-sm">
                    {member.avatar ? (
                      <img src={member.avatar} alt="" className="w-full h-full rounded-[12px] object-cover" />
                    ) : (
                      memberName[0].toUpperCase()
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-[#0F172A] truncate tracking-tight group-hover:text-blue-600 transition-colors">{memberName}</p>
                    <span className={`inline-block mt-0.5 px-1.5 py-0.1 text-[8px] font-black uppercase rounded border ${getRoleBadgeStyle(member.role)}`}>
                      {formatRoleLabel(member.role)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* MODAL: NUEVA SALA DE CHAT */}
      {showNewRoomModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-slate-200/80">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-[#0F172A] font-black uppercase italic tracking-tight">
                <Hash size={18} className="text-blue-600" />
                <h3>Nueva Sala de Chat</h3>
              </div>
              <button onClick={() => setShowNewRoomModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Nombre de la Sala *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Lanzamiento Campaña Q3"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  className="w-full px-4 py-3 text-sm md:text-xs bg-slate-100/70 border border-slate-200/80 rounded-[14px] outline-none focus:border-blue-500 focus:bg-white transition-all"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Categoría
                </label>
                <select
                  value={newRoomCategory}
                  onChange={(e) => setNewRoomCategory(e.target.value)}
                  className="w-full px-4 py-3 text-sm md:text-xs bg-slate-100/70 border border-slate-200/80 rounded-[14px] outline-none focus:border-blue-500"
                >
                  {DEFAULT_ROOM_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Descripción u Objetivo
                </label>
                <textarea
                  rows={2}
                  placeholder="Ej: Espacio para coordinar entregas y revisar material"
                  value={newRoomDescription}
                  onChange={(e) => setNewRoomDescription(e.target.value)}
                  className="w-full px-4 py-3 text-sm md:text-xs bg-slate-100/70 border border-slate-200/80 rounded-[14px] outline-none focus:border-blue-500 focus:bg-white transition-all resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewRoomModal(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-[14px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white bg-[#0F172A] hover:bg-slate-800 rounded-[14px] shadow-sm"
                >
                  Crear Sala
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADJUNTAR ENLACE O ARCHIVO */}
      {showAttachmentModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-slate-200/80">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-[#0F172A] font-black uppercase italic tracking-tight">
                <Paperclip size={18} className="text-blue-600" />
                <h3>Adjuntar Enlace o Archivo</h3>
              </div>
              <button onClick={() => setShowAttachmentModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Título o Etiqueta
                </label>
                <input
                  type="text"
                  placeholder="Ej: Google Drive - Material Bruto"
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  className="w-full px-4 py-3 text-sm md:text-xs bg-slate-100/70 border border-slate-200/80 rounded-[14px] outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  URL del Enlace o Archivo *
                </label>
                <input
                  type="text"
                  placeholder="https://drive.google.com/..."
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  className="w-full px-4 py-3 text-sm md:text-xs bg-slate-100/70 border border-slate-200/80 rounded-[14px] outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAttachmentModal(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-[14px]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => setShowAttachmentModal(false)}
                  disabled={!attachmentUrl.trim()}
                  className="px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-[14px] shadow-sm"
                >
                  Confirmar Adjunto
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
