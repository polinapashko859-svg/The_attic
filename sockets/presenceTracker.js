class PresenceTracker {
    constructor() {
        this.socketsByUser = new Map();
    }

    connect(userId, socketId) {
        const key = Number(userId);
        const sockets = this.socketsByUser.get(key) || new Set();
        const isFirstConnection = sockets.size === 0;
        sockets.add(socketId);
        this.socketsByUser.set(key, sockets);
        return isFirstConnection;
    }

    disconnect(userId, socketId) {
        const key = Number(userId);
        const sockets = this.socketsByUser.get(key);
        if (!sockets || !sockets.delete(socketId) || sockets.size > 0) return false;
        this.socketsByUser.delete(key);
        return true;
    }

    getOnlineUserIds() {
        return [...this.socketsByUser.keys()];
    }
}

module.exports = PresenceTracker;
