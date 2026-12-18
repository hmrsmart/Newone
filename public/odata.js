//    var hostUrl = 'https://services.syncfusion.com/js/production/api/orders';
//    var data = new ej.data.DataManager({
//        url: hostUrl,
//        adaptor: new ej.data.WebApiAdaptor(),
//        crossDomain: true
//    });
//    var grid = new ej.grids.Grid({
//        dataSource: data,
//        allowPaging: true,
//        columns: [
//            { field: 'OrderID', headerText: 'Order ID', width: 130, textAlign: 'Right' },
//            { field: 'CustomerID', headerText: 'Customer ID', width: 170 },
//            { field: 'EmployeeID', headerText: 'Employee ID', width: 135, textAlign: 'Right' },
//            { field: 'Freight', headerText: 'Freight', width: 160, textAlign: 'Right', format: 'C2' },
//            { field: 'ShipCountry', headerText: 'Ship Country', width: 150, textAlign: 'Center' },
//        ]
//    });
//

var gqlStr = function (v) { return JSON.stringify(v == null ? '' : String(v)); };
var gqlInt = function (v) { var n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : 0; };

var data = new ej.data.DataManager({
    url: 'api/graphql',
    headers: typeof csrfp !== 'undefined' ? [{ 'X-CSRF-Token': csrfp }] : [],
    adaptor: new ej.data.GraphQLAdaptor({
        response: {
            result: 'empInfos.nodes',
            count: 'empInfos.totalCount'
        },
    offline: true,
        query: `query {
  empInfos {
    nodes {
      id
      address
      birthDat
      empNam
      empId
      empNo
      username
    }
    totalCount
  }
}`,
    getMutation: function (action) {
            if (action === 'insert') {
                var vals1 = grid.editModule.editModule.args.data;
                return `mutation {
  createEmpInfo(
    input: { empInfo: { empNo: ${gqlInt(vals1.empNo)}, empId: ${gqlStr(vals1.empId)}, empNam: ${gqlStr(vals1.empNam)}, username: ${gqlStr(vals1.username)}, address: ${gqlStr(vals1.address)}, birthDat: ${gqlStr(vals1.birthDat)} } }
  ) {
    clientMutationId
  }
}`;
            }
            if (action === 'update') {
                var vals2 = grid.editModule.editModule.args.data;
                return `mutation {
  updateEmpInfo(
    input: { patch: { empNo: ${gqlInt(vals2.empNo)}, empId: ${gqlStr(vals2.empId)}, empNam: ${gqlStr(vals2.empNam)}, username: ${gqlStr(vals2.username)}, address: ${gqlStr(vals2.address)}, birthDat: ${gqlStr(vals2.birthDat)} }, id: ${gqlInt(vals2.id)} }
  ) {
    clientMutationId
  }
}`;
            }
            return '';
        }
    })
})

//console.log(data)
ej.grids.Grid.Inject(ej.grids.Page);
    var grid = new ej.grids.Grid({
        dataSource: data,
        allowPaging: true,
        height: 365,
    editSettings: { allowEditing: true, allowAdding: true, allowDeleting: true, mode: 'Normal', newRowPosition: 'Top' },
        columns: [
            { field: 'id', headerText: 'Order ID', width: 120, textAlign: 'Right' },
            { field: 'empNam', headerText: 'Customer Name', width: 150 },
            { field: 'birthDat', headerText: 'Order Date', width: 135, format: 'yMd', textAlign: 'Right' },
            { field: 'empId', width: 120, textAlign: 'Right' },
            { field: 'empNo', headerText: 'Shipped Date', width: 140, textAlign: 'Right' },
            { field: 'username', headerText: 'Customer Name', width: 150 },
            { field: 'address', headerText: 'Ship Country', width: 150 }
        ],
        pageSettings: { pageCount: 4, pageSizes: true }
    });

grid.appendTo('#Grid');
