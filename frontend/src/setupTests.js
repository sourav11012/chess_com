global.IS_REACT_ACT_ENVIRONMENT = true;

HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
