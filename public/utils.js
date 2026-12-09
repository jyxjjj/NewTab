function createNotification(title, message) {
    chrome.notifications.create({
        type: "basic",
        iconUrl: "newtab/chrome.png",
        title: title,
        message: message
    });
}
